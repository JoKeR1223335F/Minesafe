/*
 * Banco de comunicacion Proteus -> aMQTT (TCP 1883).
 * Lecturas sinteticas: no adquiere los sensores del circuito definitivo.
 * Contrato: Construccion Logica/Formato de Mensaje.md.
 *
 * Bridge usa el UART del sample MQTT Examples a 115200; no es COMPIM.
 * JSON por streaming en bloques pequeños: evita duplicarlo en los 2 KB
 * de SRAM del Uno y evita una transaccion Bridge por cada caracter.
 * Archivo autocontenido: VSM copia main.ino al directorio temporal.
 */
#include <core.h>
#include <cpu.h>
#include <bridge.h>
#include <BridgeClient.h>
#include <pubsubclient.h>
#include <string.h>
#include <avr/pgmspace.h>

#ifndef MINESAFE_MQTT_PORT
#define MINESAFE_MQTT_PORT 1883
#endif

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

#ifdef MINESAFE_FLEET_POSITIONS
const int32_t fleetPositions[][2] PROGMEM = MINESAFE_FLEET_POSITIONS;
const uint8_t fleetSize = sizeof(fleetPositions) / sizeof(fleetPositions[0]);
const uint8_t fixedCount = 3;
const uint8_t playbackMinutes = 32;
uint8_t fleetIndex = 0;
uint8_t fixedIndex = 0;
uint8_t fixedHistorySent = 0;
uint16_t fleetRound = 0;
unsigned long nextFleet = 0;
char fleetDevice[] = "PROTEUS-VSM-000";
char fleetWorker[] = "550e8400-e29b-41d4-a716-446655450000";
char fleetTopic[69];
#endif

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
  uint8_t buffer[40];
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

void selectSample(uint8_t phase) {
  phase %= 9;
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

void printCoordinate(Print &out, int32_t microdegrees) {
  if (microdegrees < 0) {
    out.print('-');
    microdegrees = -microdegrees;
  }
  out.print(microdegrees / 1000000L);
  out.print('.');
  uint32_t fraction = microdegrees % 1000000L;
  for (uint32_t divisor = 100000L; divisor > 0; divisor /= 10) {
    out.print((fraction / divisor) % 10);
  }
}

void emitTelemetry(Print &out, const char *worker, const char *device, const int32_t *position) {
  out.print(F("{\"worker_uuid\":\""));
  out.print(worker);
  out.print(F("\",\"device_id\":\""));
  out.print(device);
  out.print(F("\",\"device_type\":\"MULTIGAS\",\"status\":\"ACTIVE\","));
  if (position != NULL) {
    out.print(F("\"latitude\":"));
    printCoordinate(out, pgm_read_dword(position));
    out.print(F(",\"longitude\":"));
    printCoordinate(out, pgm_read_dword(position + 1));
    out.print(',');
  }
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

bool publishSample(bool alert, const char *topic, const char *worker, const char *device, const int32_t *position) {
  LengthCounter counter;
  if (alert) emitAlert(counter); else emitTelemetry(counter, worker, device, position);
  if (!client.beginPublish(topic, counter.count, false)) return false;
  MqttWriter writer;
  if (alert) emitAlert(writer); else emitTelemetry(writer, worker, device, position);
  writer.flush();
  client.endPublish();
  if (!writer.ok) tcp.stop();  // Descarta un paquete incompleto.
  return writer.ok;
}

#ifdef MINESAFE_FLEET_POSITIONS
void printHundredths(Print &out, uint16_t value) {
  out.print(value / 100);
  out.print('.');
  out.print(value / 10 % 10);
  out.print(value % 10);
}

void emitFixedSamples(Print &out, uint8_t sensor, bool history) {
  const uint8_t count = history ? playbackMinutes : 1;
  out.print('[');
  for (uint8_t i = 0; i < count; ++i) {
    uint16_t minute = history ? i : playbackMinutes + fleetRound;
    // Centésimas: referencia estable, CO creciente o ascenso de H₂S con caída de O₂.
    uint8_t ramp = minute < playbackMinutes ? minute : playbackMinutes - 1;
    uint8_t variation = minute % 5;
    if (i) out.print(',');
    out.print('[');
    printHundredths(out, sensor == 1 ? 500 + ramp * 59 : 420 + variation * 10);
    out.print(',');
    printHundredths(out, sensor == 2 ? 40 + ramp * 14 : 35 + variation * 2);
    out.print(',');
    printHundredths(out, sensor == 2 ? 2080 - ramp * 48 / 10 : 2078 + variation * 2);
    out.print(']');
  }
  out.print(']');
}

bool publishFixed(uint8_t sensor, bool history) {
  strcpy_P(fleetTopic, PSTR("minesafe/lab/proteus/fixed/0/"));
  fleetTopic[sizeof("minesafe/lab/proteus/fixed/") - 1] = '1' + sensor;
  strcat_P(fleetTopic, history ? PSTR("history") : PSTR("live"));
  LengthCounter counter;
  emitFixedSamples(counter, sensor, history);
  if (!client.beginPublish(fleetTopic, counter.count, false)) return false;
  MqttWriter writer;
  emitFixedSamples(writer, sensor, history);
  writer.flush();
  client.endPublish();
  if (!writer.ok) tcp.stop();
  return writer.ok;
}

void publishFleet() {
  if ((long)(millis() - nextFleet) < 0) return;
  nextFleet = millis() + 250UL;
  if (fixedHistorySent < fixedCount) {
    if (publishFixed(fixedHistorySent, true)) ++fixedHistorySent;
    return;
  }

  uint8_t number = fleetIndex + 1;
  fleetDevice[sizeof(fleetDevice) - 3] = fleetWorker[sizeof(fleetWorker) - 3] = '0' + number / 10;
  fleetDevice[sizeof(fleetDevice) - 2] = fleetWorker[sizeof(fleetWorker) - 2] = '0' + number % 10;
  strcpy_P(fleetTopic, PSTR("industrial/workers/"));
  strcat(fleetTopic, fleetWorker);
  strcat_P(fleetTopic, PSTR("/telemetry"));
  selectSample((fleetRound + fleetIndex) % 9);
  if (!publishSample(false, fleetTopic, fleetWorker, fleetDevice, fleetPositions[fleetIndex])) return;
  if (++fleetIndex == fleetSize) {
    fleetIndex = 0;
    ++fleetRound;
  }
  if (fleetIndex % 8 == 0) {
    if (publishFixed(fixedIndex, false)) fixedIndex = (fixedIndex + 1) % fixedCount;
  }
}
#endif

void connectMqtt() {
  if (client.connected() || (long)(millis() - nextConnect) < 0) return;
  nextConnect = millis() + 5000UL;
  char will[80];
  strcpy_P(will, PSTR("{\"device_id\":\"GAS-DETECTOR-001\",\"status\":\"OFFLINE\"}"));
  if (client.connect(DEVICE_ID, STATUS_TOPIC, 0, true, will)) {
    client.publish(STATUS_TOPIC,
        "{\"device_id\":\"GAS-DETECTOR-001\",\"status\":\"ONLINE\"}", true);
    lastLevel = "";  // Republicar nivel actual tras una reconexion.
    Console.println(F("Detector conectado a MQTT"));
  }
}

void setup() {
  // Baudrate explicito: no depender del valor por defecto de Bridge (250000).
  Bridge.begin(115200);
  Console.begin();
  client.setServer("127.0.0.1", MINESAFE_MQTT_PORT);
  client.setBufferSize(192);  // Solo CONNECT y cabecera/topic del streaming.
  client.setKeepAlive(30);
  client.setSocketTimeout(10);
  nextConnect = millis() + 1000UL;
}

void loop() {
  connectMqtt();
  client.loop();
  if (client.connected() && (long)(millis() - nextPublish) >= 0) {
    selectSample(sequence);
    if (publishSample(false, TELEMETRY_TOPIC, WORKER_UUID, DEVICE_ID, NULL)) {
      if (strcmp(lastLevel, level) != 0 && publishSample(true, ALERT_TOPIC, WORKER_UUID, DEVICE_ID, NULL)) {
        lastLevel = level;
      }
      sequence = (sequence + 1) % 9;
    }
    nextPublish = millis() + 2000UL;
  }
#ifdef MINESAFE_FLEET_POSITIONS
  if (client.connected()) publishFleet();
#endif
  delay(10);
}
