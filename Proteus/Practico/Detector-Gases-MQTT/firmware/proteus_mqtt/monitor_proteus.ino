/*
 * Monitor de alertas MQTT del banco Proteus.
 * LCD 16x2 del sample: RS=7, E=6, D4..D7=5,4,3,2.
 * Buffer fijo y sin copias String: el Uno dispone de 2 KB de SRAM.
 * El LCD 20x4 I2C del detector fisico es un montaje diferente.
 */
#include <core.h>
#include <cpu.h>
#include <bridge.h>
#include <BridgeClient.h>
#include <pubsubclient.h>
#include <LiquidCrystal.h>
#include <string.h>
#include <avr/pgmspace.h>

#ifndef MINESAFE_MQTT_PORT
#define MINESAFE_MQTT_PORT 1883
#endif

BridgeClient tcp;
PubSubClient client(tcp);
LiquidCrystal lcd(7, 6, 5, 4, 3, 2);
const char *ALERT_TOPIC = "industrial/workers/+/alerts";
const char *ACK_TOPIC = "industrial/devices/GAS-MONITOR-001/status";
unsigned long nextConnect = 0;
const char *pendingLevel = 0;

void showLevel(const char *level, const char *text, const char *topic) {
  lcd.clear();
  lcd.setCursor(0, 0);
  lcd.print(text);
  lcd.setCursor(0, 1);
  const char *worker = strstr(topic, "industrial/workers/");
  if (worker) {
    worker += strlen("industrial/workers/");
    for (uint8_t i = 0; i < 16 && worker[i] && worker[i] != '/'; ++i)
      lcd.write(worker[i]);
  }
  pendingLevel = level;
}

void onMessage(char *topic, uint8_t *payload, unsigned int length) {
  // Escanear el payload acotado en el buffer MQTT, sin una segunda copia en SRAM.
  for (unsigned int offset = 0; offset + 7 < length; ++offset) {
    if (memcmp_P(payload + offset, PSTR("\"level\""), 7) != 0) continue;
    unsigned int start = offset + 7;
    while (start < length && (payload[start] == ' ' || payload[start] == '\t')) ++start;
    if (start == length || payload[start++] != ':') continue;
    while (start < length && (payload[start] == ' ' || payload[start] == '\t')) ++start;
    const uint8_t *level = payload + start;
    const unsigned int available = length - start;
    if (available >= 8 && memcmp_P(level, PSTR("\"DANGER\""), 8) == 0) {
      showLevel("DANGER", "PELIGRO", topic);
      return;
    }
    if (available >= 9 && memcmp_P(level, PSTR("\"WARNING\""), 9) == 0) {
      showLevel("WARNING", "PRECAUCION", topic);
      return;
    }
    if (available >= 6 && memcmp_P(level, PSTR("\"SAFE\""), 6) == 0) {
      showLevel("SAFE", "SEGURO", topic);
      return;
    }
    if (available >= 14 && memcmp_P(level, PSTR("\"SENSOR_FAULT\""), 14) == 0) {
      showLevel("SENSOR_FAULT", "FALLO SENSOR", topic);
      return;
    }
  }
  showLevel("INVALID", "ALERTA INVALIDA", topic);
}

void setup() {
  Bridge.begin(115200);
  Console.begin();
  lcd.begin(16, 2);
  lcd.print("MineSafe MQTT");
  lcd.setCursor(0, 1);
  lcd.print("Conectando...");
  client.setServer("127.0.0.1", MINESAFE_MQTT_PORT);
  client.setBufferSize(384);  // Incluye payload Y topic de ~62 bytes.
  client.setKeepAlive(30);
  client.setCallback(onMessage);
}

void loop() {
  if (!client.connected() && (long)(millis() - nextConnect) >= 0) {
    nextConnect = millis() + 5000UL;
    if (client.connect("GAS-MONITOR-001")) {
      client.subscribe(ALERT_TOPIC, 0);
      lcd.clear();
      lcd.print("MineSafe MQTT");
      lcd.setCursor(0, 1);
      lcd.print("Esperando alerta");
    }
  }
  client.loop();
  if (pendingLevel && client.connected()) {
    char ack[40];
    strcpy(ack, "{\"level\":\"");
    strcat(ack, pendingLevel);
    strcat(ack, "\"}");
    if (client.publish(ACK_TOPIC, ack, true)) pendingLevel = 0;
  }
  delay(10);
}
