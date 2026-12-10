#!/usr/bin/env python3
"""Calcula presupuesto y capacidad. Con --excel genera un libro con fórmulas.

python -B comun/presupuesto/calcular_presupuesto.py --excel
Solo --excel requiere openpyxl. Entradas: supuestos.json y partidas.csv.
"""
import argparse
import csv
import json
import math
from collections import defaultdict
from decimal import Decimal
from pathlib import Path

HERE = Path(__file__).resolve().parent
VARIANTS = ("bajo", "base", "alto")


def amount(value):
    return Decimal(str(value))


def main():
    parser = argparse.ArgumentParser(description=__doc__)
    parser.add_argument("--excel", action="store_true")
    args = parser.parse_args()
    cfg = json.loads((HERE / "supuestos.json").read_text(encoding="utf-8"))
    with (HERE / "partidas.csv").open(encoding="utf-8-sig", newline="") as f:
        rows = list(csv.DictReader(f, delimiter=";"))
    ids = [r["id"] for r in rows]
    assert len(ids) == len(set(ids)), "IDs duplicados"
    by_id = {r["id"]: r for r in rows}
    allowed = {"SUMINISTRO", "IMPLEMENTACION", "OPEX_EXTERNO",
               "PERSONAL_INTERNO", "CONDICIONAL"}
    for row in rows:
        assert row["tipo"] in allowed
        assert amount(row["cantidad"]) >= 0
        assert 0 <= amount(row["bajo_usd"]) <= amount(row["base_usd"]) <= amount(row["alto_usd"])
        assert row["logistica"] in {"0", "1"}
        assert int(row["desde_ano"]) >= 1
    n = math.ceil(cfg["trabajadores_simultaneos"] * (1 + amount(cfg["reserva_personales"])))
    assert int(by_id["PE01"]["cantidad"]) == n
    assert int(by_id["LF04"]["cantidad"]) == round(cfg["longitud_ruta_m"] * (1 + cfg["reserva_cable"]))
    assert int(by_id["FI01"]["cantidad"]) == cfg["estaciones_fijas_activas"] + cfg["estaciones_fijas_reserva"]
    assert int(by_id["UB01"]["cantidad"]) == cfg["celdas_uwb"]
    assert int(by_id["UB02"]["cantidad"]) + cfg["celdas_uwb"] * cfg["tags_por_kit"] == n
    assert int(by_id["OP05"]["cantidad"]) == cfg["cilindros_gas_anuales_presupuestados"]

    def total(variant, predicate):
        return sum((amount(r["cantidad"]) * amount(r[f"{variant}_usd"])
                    for r in rows if predicate(r)), Decimal(0))

    scenarios = {}
    for v in VARIANTS:
        hardware = total(v, lambda r: r["tipo"] == "SUMINISTRO")
        implementation = total(v, lambda r: r["tipo"] == "IMPLEMENTACION")
        logistics = total(v, lambda r: r["tipo"] == "SUMINISTRO" and r["logistica"] == "1") * amount(cfg["logistica_sobre_suministros"])
        direct = hardware + implementation + logistics
        contingency = direct * amount(cfg["contingencia_inversion"])
        investment = direct + contingency
        tax = investment * amount(cfg["igv"])
        annual = []
        for year in range(1, cfg["anos_tco"] + 1):
            external = total(v, lambda r: r["tipo"] == "OPEX_EXTERNO" and int(r["desde_ano"]) <= year)
            internal = total(v, lambda r: r["tipo"] == "PERSONAL_INTERNO" and int(r["desde_ano"]) <= year)
            annual.append({"ano": year, "externo": external,
                           "personal_interno_imputado": internal,
                           "economico_total": external + internal})
        dc = lambda r: r["tipo"] == "CONDICIONAL" and r["grupo"] in {"Capacidad DC", "Ciclo de vida"}
        dc_direct = total(v, dc) + total(v, lambda r: dc(r) and r["logistica"] == "1") * amount(cfg["logistica_sobre_suministros"])
        groups = defaultdict(Decimal)
        for row in rows:
            if row["tipo"] in {"SUMINISTRO", "IMPLEMENTACION"}:
                groups[row["grupo"]] += amount(row["cantidad"]) * amount(row[f"{v}_usd"])
        scenarios[v] = {
            "suministros": hardware, "implementacion": implementation,
            "logistica": logistics, "subtotal_directo": direct,
            "contingencia": contingency, "inversion_sin_igv": investment,
            "igv_inversion": tax, "inversion_con_igv": investment + tax,
            "inversion_sin_igv_pen": investment * amount(cfg["pen_por_usd_planificacion"]),
            "inversion_con_igv_pen": (investment + tax) * amount(cfg["pen_por_usd_planificacion"]),
            "operacion_anual": annual,
            "piloto_inversion_mas_operacion_externa_sin_igv": investment + annual[0]["externo"] * amount(cfg["meses_operacion_piloto"]) / 12,
            "piloto_economico_sin_igv": investment + annual[0]["economico_total"] * amount(cfg["meses_operacion_piloto"]) / 12,
            "tco_externo_sin_igv": investment + sum(a["externo"] for a in annual),
            "tco_economico_sin_igv": investment + sum(a["economico_total"] for a in annual),
            "ampliacion_dc_condicional_sin_igv": dc_direct * (1 + amount(cfg["contingencia_inversion"])),
            "grupos_directos": dict(groups),
        }

    def capacity(workers, fixed):
        gas_rate = workers / cfg["periodo_gas_personal_s"] + fixed / cfg["periodo_fijo_s"]
        position_rate = workers / cfg["periodo_posicion_s"]
        bps = gas_rate * cfg["bytes_telemetria"] + position_rate * cfg["bytes_posicion"]
        raw_year = bps * 86400 * 365 / 1e12
        return {
            "gas_mensajes_s": gas_rate, "posicion_registros_s": position_rate,
            "payload_mbit_s": bps * 8 / 1e6,
            "con_margen_mbit_s": bps * 8 / 1e6 * cfg["factor_trafico"],
            "crudo_gb_30_dias": bps * 86400 * 30 / 1e9,
            "crudo_tb_365_dias": raw_year,
            "bd_tb_dos_copias_y_reserva_12_meses": raw_year
                * cfg["factor_almacenamiento_filas_indices"] * cfg["copias_bd"]
                * (1 + cfg["reserva_almacenamiento"]),
        }

    gas_liters = (cfg["trabajadores_simultaneos"] * cfg["pruebas_gas_por_equipo_dia"]
                  * cfg["mezclas_por_prueba"] * cfg["litros_por_mezcla_por_prueba"]
                  * cfg["dias_operacion_anual_presupuesto"])
    cylinders = math.ceil(gas_liters / cfg["litros_cilindro"])
    assert cfg["cilindros_gas_anuales_presupuestados"] >= cylinders
    partial_fleet = {}
    for v in VARIANTS:
        partial_fleet[v] = (
            amount(1320) * amount(by_id["PE01"][f"{v}_usd"])
            + amount(198) * amount(by_id["FI01"][f"{v}_usd"])
        )
    report = {
        "version": cfg["version"], "fecha": cfg["fecha_estimacion"],
        "moneda": "USD", "partidas": len(rows),
        "supuestos": cfg, "escenarios": scenarios,
        "capacidad_piloto": capacity(cfg["trabajadores_simultaneos"], cfg["estaciones_fijas_activas"]),
        "capacidad_programa_1200_180": capacity(1200, 180),
        "gas_patron_litros_ano": gas_liters,
        "cilindros_minimos_calculados": cylinders,
        "fte_puesto_noc_24x7": 8760 / cfg["horas_productivas_fte_anual"],
        "fte_noc_dedicacion_piloto": 8760 / cfg["horas_productivas_fte_anual"] * cfg["fraccion_puesto_noc_24x7"],
        "solo_flota_1320_personales_198_estaciones_sin_recargos": partial_fleet,
        "nota": "Rangos presupuestarios por precios unitarios; no intervalos estadisticos ni cotizaciones. TCO sin IGV, sin inflacion y sin crecimiento. Condicionales fuera del total principal. OPEX externo incluye coste empleador de personal nuevo; no aplicar IGV indiscriminadamente a todo el OPEX.",
    }
    def convert(obj):
        if isinstance(obj, Decimal):
            return float(obj.quantize(Decimal("0.01")))
        raise TypeError(type(obj).__name__)
    (HERE / "resumen.json").write_text(json.dumps(
        report, ensure_ascii=False, indent=2, default=convert, allow_nan=False
    ) + "\n", encoding="utf-8")
    lines = [
        "# Resumen calculado del presupuesto",
        "",
        "Generado por `calcular_presupuesto.py`. Valores USD; escenario piloto 1 km / 50 personas / 12 estaciones activas.",
        "",
        "| Concepto | Bajo | Base | Alto |",
        "|---|---:|---:|---:|",
    ]
    for label, key in (
        ("Suministros", "suministros"), ("Implementación", "implementacion"),
        ("Logística", "logistica"), ("Contingencia", "contingencia"),
        ("Inversión sin IGV", "inversion_sin_igv"),
        ("Inversión con IGV", "inversion_con_igv"),
        ("Inversión + 3 meses OPEX externo, sin IGV", "piloto_inversion_mas_operacion_externa_sin_igv"),
        ("TCO externo 3 años, sin IGV", "tco_externo_sin_igv"),
        ("TCO económico 3 años, sin IGV", "tco_economico_sin_igv"),
        ("Ampliación DC condicional, sin IGV", "ampliacion_dc_condicional_sin_igv"),
    ):
        lines.append("| " + label + " | " + " | ".join(f"{scenarios[v][key]:,.2f}" for v in VARIANTS) + " |")
    lines += ["", "## Operación anual", "",
              "| Año | OPEX externo base | Personal existente imputado | Total económico base |",
              "|---|---:|---:|---:|"]
    for a in scenarios["base"]["operacion_anual"]:
        lines.append(f'| {a["ano"]} | {a["externo"]:,.2f} | {a["personal_interno_imputado"]:,.2f} | {a["economico_total"]:,.2f} |')
    lines += ["", "## Grupos de inversión directa", "", "| Grupo | USD base |", "|---|---:|"]
    for group, value in scenarios["base"]["grupos_directos"].items():
        lines.append(f"| {group} | {value:,.2f} |")
    lines += ["", report["nota"], ""]
    (HERE / "resumen.md").write_text("\n".join(lines), encoding="utf-8")
    if args.excel:
        export_excel(rows, cfg)
    print("\n".join(lines[:18]))
    print(f"\nValidado: {len(rows)} partidas. Resultados en {HERE}")


def export_excel(rows, cfg):
    from openpyxl import Workbook
    from openpyxl.styles import Font, PatternFill, Alignment
    from openpyxl.workbook.properties import CalcProperties

    wb = Workbook()
    note = wb.active
    note.title = "LEEME"
    for text in [
        "MineSafe - presupuesto piloto - 08/12/2026",
        "Piloto propuesto: 1 km de ruta nueva LF; 50 personas; 12 estaciones activas.",
        "Estimación de ingeniería. Referencias de precios y alcance en documento 09.",
        "Editar cantidades y precios en Partidas y tasas en Tasas. Excel recalcula fórmulas.",
        "Bajo/base/alto son rangos unitarios con la misma cantidad, no ofertas comerciales.",
        "SUPUESTO: reutilización de DC y NOC SHP con capacidad verificada.",
        "CONDICIONAL no entra en la inversión principal. No sumar adaptadores alternativos sin rediseño.",
        "OPEX_EXTERNO incluye personal nuevo; PERSONAL_INTERNO es tiempo económico imputado.",
        "Licencia UWB inicial incluida en kits; renovación y celdas de sensores desde año 2.",
        "TCO de tres años sin IGV, inflación o crecimiento. IGV de inversión mostrado aparte.",
        "Tipo de cambio es hipótesis de planificación. Sin oferta vinculante de proveedores.",
        "Cambiar supuestos técnicos exige redimensionar cantidades; no es un diseño RF automático.",
        "El JSON/Markdown son instantáneas verificadas; editar Excel no modifica esos archivos.",
    ]:
        note.append([text])
    note.column_dimensions["A"].width = 120
    rates = wb.create_sheet("Tasas")
    rates.append(["Parámetro", "Valor"])
    for key in ("pen_por_usd_planificacion", "igv", "logistica_sobre_suministros",
                "contingencia_inversion", "meses_operacion_piloto", "anos_tco"):
        rates.append([key, cfg[key]])
    ws = wb.create_sheet("Partidas")
    headers = list(rows[0])
    ws.append(headers + ["total_bajo_usd", "total_base_usd", "total_alto_usd"])
    for i, row in enumerate(rows, 2):
        values = []
        for h in headers:
            value = row[h]
            values.append(float(value) if h in {"cantidad", "bajo_usd", "base_usd", "alto_usd", "logistica", "desde_ano"} else value)
        ws.append(values + [f"=F{i}*G{i}", f"=F{i}*H{i}", f"=F{i}*I{i}"])
    end = len(rows) + 1
    s = wb.create_sheet("Resumen")
    s.append(["Concepto", "Bajo USD", "Base USD", "Alto USD", "Base PEN"])
    labels = [
        "Suministros", "Implementación", "Logística", "Subtotal directo",
        "Contingencia", "Inversión sin IGV", "IGV inversión", "Inversión con IGV",
        "OPEX externo año 1", "Personal interno anual imputado", "OPEX económico año 1",
        "OPEX externo año 2 y 3", "Inversión + 3 meses OPEX externo sin IGV",
        "TCO externo 3 años sin IGV", "TCO económico 3 años sin IGV",
    ]
    for label in labels:
        s.append([label])
    for col, cost in zip("BCD", "NOP"):
        rng = f"Partidas!${cost}$2:${cost}${end}"
        typ = f"Partidas!$B$2:$B${end}"
        start = f"Partidas!$K$2:$K${end}"
        formulas = {
            2: f'SUMIF({typ},"SUMINISTRO",{rng})',
            3: f'SUMIF({typ},"IMPLEMENTACION",{rng})',
            4: f'SUMIFS({rng},{typ},"SUMINISTRO",Partidas!$J$2:$J${end},1)*Tasas!$B$4',
            5: f"SUM({col}2:{col}4)", 6: f"{col}5*Tasas!$B$5",
            7: f"{col}5+{col}6", 8: f"{col}7*Tasas!$B$3", 9: f"{col}7+{col}8",
            10: f'SUMIFS({rng},{typ},"OPEX_EXTERNO",{start},"<=1")',
            11: f'SUMIF({typ},"PERSONAL_INTERNO",{rng})',
            12: f"{col}10+{col}11",
            13: f'SUMIFS({rng},{typ},"OPEX_EXTERNO",{start},"<=2")',
            14: f"{col}7+{col}10*Tasas!$B$6/12",
            15: f"{col}7+{col}10+{col}13*(Tasas!$B$7-1)",
            16: f"{col}15+{col}11*Tasas!$B$7",
        }
        for row, formula in formulas.items():
            s[f"{col}{row}"] = "=" + formula
    for i in range(2, 17):
        s[f"E{i}"] = f"=C{i}*Tasas!$B$2"
    inventory = wb.create_sheet("Inventario SHP")
    with (HERE / "inventario_shp.csv").open(encoding="utf-8-sig", newline="") as f:
        for row in csv.reader(f, delimiter=";"):
            inventory.append(row)
    for sheet in wb:
        sheet.freeze_panes = "A2"
        sheet.auto_filter.ref = sheet.dimensions
        for cell in sheet[1]:
            cell.font = Font(bold=True, color="FFFFFF")
            cell.fill = PatternFill("solid", fgColor="17436A")
        if sheet.title != "LEEME":
            for cells in sheet.columns:
                letter = cells[0].column_letter
                sheet.column_dimensions[letter].width = min(65, max(14, max(len(str(c.value or "")) for c in cells[:15]) + 2))
        for row in sheet.iter_rows(min_row=2):
            for cell in row:
                cell.alignment = Alignment(vertical="top", wrap_text=True)
                if cell.data_type == "f":
                    cell.number_format = '#,##0.00'
    wb.calculation = CalcProperties(calcId=0, fullCalcOnLoad=True)
    wb.save(HERE / "presupuesto_piloto.xlsx")


if __name__ == "__main__":
    main()
