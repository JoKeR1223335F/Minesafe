/*
 * Banco de comunicacion Proteus -> aMQTT (TCP 1883).
 * Lecturas sinteticas: no adquiere los sensores del circuito definitivo.
 * Contrato: Construccion Logica/Formato de Mensaje.md.
 *
 * Bridge usa el UART del sample MQTT Examples a 115200; no es COMPIM.
 * JSON por streaming en bloques de 64 bytes: evita duplicarlo en los 2 KB
 * de SRAM del Uno y evita una transaccion Bridge por cada caracter.
 * Archivo autocontenido: VSM copia main.ino al directorio temporal.
 */
#include <core.h>
#include <cpu.h>
#include <bridge.h>
#include <BridgeClient.h>
#include <pubsubclient.h>
#include <string.h>

BridgeClient tcp;
PubSubClient client(tcp);

const char *DEVICE_ID = "GAS-DETECTOR-001";
const char *WORKER_UUID = "550e8400-e29b-41d4-a716-446655440000";
const char *TELEMETRY_TOPIC =
    "industrial/workers/550e8400-e29b-41d4-a716-446655440000/telemetry";
const char *ALERT_TOPIC =
    "industrial/workers/550e8400-e29b-41d4-a716-446655440000/alerts";
const char *STATUS_TOPIC = "industrial/devices/GAS-DETECTOR-001/status";

// Tipos locales fuera de firmas: mksketch genera prototipos antes de ellos.
struct Sample {
  float o2;
  int co;
  float h2s;
  int lel;
  long co2;
  float no2;
  float gasTemperature;
  float ambientTemperature;
  int heartRate;
};
const Sample samples[] = {
    {20.8, 4, 0.3, 1, 1475, 0.1, 35.5, 25.5, 78},
    {19.0, 30, 6.5, 12, 6000, 0.8, 42.0, 28.0, 92},
    {17.5, 60, 12.0, 25, 32000, 2.0, 55.0, 31.0, 110}
};
const Sample *sample = &samples[0];
const char *level = "SAFE";
const char *lastLevel = "";
uint8_t sequence = 0;
unsigned long nextPublish = 0;
unsigned long nextConnect = 0;

class LengthCounter : public Print {
 public:
  size_t count = 0;
  size_t write(uint8_t) override { ++count; return 1; }
  size_t write(const uint8_t *, size_t size) override {
    count += size;
    return size;
  }
};

class MqttWriter : public Print {
 public:
  uint8_t buffer[64];
  uint8_t used = 0;
  bool ok = true;
  size_t write(uint8_t byte) override {
    if (!ok) return 0;
    buffer[used++] = byte;
    if (used == sizeof(buffer)) flush();
    return ok ? 1 : 0;
  }
  void flush() {
    if (used && ok) ok = client.write(buffer, used) == used;
    used = 0;
  }
};

void selectSample() {
  uint8_t phase = sequence % 9;
  sample = &samples[phase < 4 ? 0 : (phase < 7 ? 1 : 2)];
  // Componentes.md: NO2, temperatura y BPM no tienen umbrales definidos.
  if (sample->o2 < 18 || sample->co >= 50 || sample->h2s >= 10 ||
      sample->lel >= 20 || sample->co2 >= 30000L) {
    level = "DANGER";
  } else if (sample->o2 < 19.5 || sample->o2 > 23.5 || sample->co > 25 ||
             sample->h2s > 5 || sample->lel > 10 || sample->co2 > 5000) {
    level = "WARNING";
  } else {
    level = "SAFE";
  }
}

void emitTelemetry(Print &out) {
  out.print(F("{\"worker_uuid\":\""));
  out.print(WORKER_UUID);
  out.print(F("\",\"device_id\":\""));
  out.print(DEVICE_ID);
  out.print(F("\",\"device_type\":\"MULTIGAS\",\"status\":\"ACTIVE\","));
  out.print(F("\"source\":\"PROTEUS\",\"measurements\":{\"o2\":{\"value\":"));
  out.print(sample->o2, 1);
  out.print(F(",\"unit\":\"%\"},\"co\":{\"value\":"));
  out.print(sample->co);
  out.print(F(",\"unit\":\"ppm\"},\"h2s\":{\"value\":"));
  out.print(sample->h2s, 1);
  out.print(F(",\"unit\":\"ppm\"},\"lel\":{\"value\":"));
  out.print(sample->lel);
  out.print(F(",\"unit\":\"%\"},\"co2\":{\"value\":"));
  out.print(sample->co2);
  out.print(F(",\"unit\":\"ppm\"},\"no2\":{\"value\":"));
  out.print(sample->no2, 1);
  out.print(F(",\"unit\":\"ppm\"},\"gas_temperature\":{\"value\":"));
  out.print(sample->gasTemperature, 1);
  out.print(F(",\"unit\":\"C\"},\"ambient_temperature\":{\"value\":"));
  out.print(sample->ambientTemperature, 1);
  out.print(F(",\"unit\":\"C\"},\"heart_rate\":{\"value\":"));
  out.print(sample->heartRate);
  out.print(F(",\"unit\":\"BPM\"}},\"alarm\":{\"level\":\""));
  out.print(level);
  out.print(F("\"}}"));
}

void emitAlert(Print &out) {
  out.print(F("{\"worker_uuid\":\""));
  out.print(WORKER_UUID);
  out.print(F("\",\"device_id\":\""));
  out.print(DEVICE_ID);
  out.print(F("\",\"source\":\"PROTEUS\",\"alarm\":{\"level\":\""));
  out.print(level);
  out.print(F("\"}}"));
}

bool publishSample(bool alert) {
  LengthCounter counter;
  if (alert) emitAlert(counter); else emitTelemetry(counter);
  if (!client.beginPublish(alert ? ALERT_TOPIC : TELEMETRY_TOPIC,
                           counter.count, false)) return false;
  MqttWriter writer;
  if (alert) emitAlert(writer); else emitTelemetry(writer);
  writer.flush();
  client.endPublish();
  if (!writer.ok) tcp.stop();  // Descarta un paquete incompleto.
  return writer.ok;
}

void connectMqtt() {
  if (client.connected() || (long)(millis() - nextConnect) < 0) return;
  nextConnect = millis() + 5000UL;
  char will[80];
  strcpy_P(will, PSTR("{\"device_id\":\"GAS-DETECTOR-001\",\"status\":\"OFFLINE\"}"));
  if (client.connect(DEVICE_ID, STATUS_TOPIC, 0, true, will)) {
    client.publish(STATUS_TOPIC,
        "{\"device_id\":\"GAS-DETECTOR-001\",\"status\":\"ONLINE\"}", true);
    lastLevel = "";  // Republicar nivel actual tras una reconexion.
    Console.println(F("Detector conectado a MQTT:1883"));
  }
}

void setup() {
  // Baudrate explicito: no depender del valor por defecto de Bridge (250000).
  Bridge.begin(115200);
  Console.begin();
  client.setServer("127.0.0.1", 1883);
  client.setBufferSize(192);  // Solo CONNECT y cabecera/topic del streaming.
  client.setKeepAlive(30);
  client.setSocketTimeout(10);
  nextConnect = millis() + 1000UL;
}

void loop() {
  connectMqtt();
  client.loop();
  if (client.connected() && (long)(millis() - nextPublish) >= 0) {
    selectSample();
    if (publishSample(false)) {
      if (strcmp(lastLevel, level) != 0 && publishSample(true)) lastLevel = level;
      sequence = (sequence + 1) % 9;
    }
    nextPublish = millis() + 2000UL;
  }
  delay(10);
}
