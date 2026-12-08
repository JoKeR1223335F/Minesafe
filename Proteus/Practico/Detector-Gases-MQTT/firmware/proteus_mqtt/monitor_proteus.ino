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
  // Extraer solamente alarm.level de mensajes de alerta compactos o espaciados.
  // La validacion completa de esquema y umbrales se realiza en Python.
  char message[192];
  if (length >= sizeof(message)) {
    showLevel("INVALID", "ALERTA INVALIDA", topic);
    return;
  }
  memcpy(message, payload, length);
  message[length] = '\0';
  char *level = strstr(message, "\"level\"");
  if (level) level = strchr(level + 7, ':');
  if (level) {
    ++level;
    while (*level == ' ' || *level == '\t') ++level;
    if (strncmp(level, "\"DANGER\"", 8) == 0) {
      showLevel("DANGER", "PELIGRO", topic);
      return;
    }
    if (strncmp(level, "\"WARNING\"", 9) == 0) {
      showLevel("WARNING", "PRECAUCION", topic);
      return;
    }
    if (strncmp(level, "\"SAFE\"", 6) == 0) {
      showLevel("SAFE", "SEGURO", topic);
      return;
    }
    if (strncmp(level, "\"SENSOR_FAULT\"", 14) == 0) {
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
  client.setServer("127.0.0.1", 1883);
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
