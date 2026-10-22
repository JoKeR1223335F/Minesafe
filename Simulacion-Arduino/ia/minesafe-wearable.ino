/*
  MineSafe Cloud - Wearable multigas emulado (ESP32 en Velxio)

  Publica por MQTT el mismo JSON que el wearable real:
    topic: shp/mina/wearable/<DEVICE_ID>

  Potenciometros (todos en pines ADC1, los unicos fiables con WiFi activo):
    Fila superior:  O2 -> GPIO32 | CO -> GPIO33 | H2S -> GPIO34
    Fila inferior:  LEL -> GPIO35 | CO2 -> GPIO39 (VN) | NO2 -> GPIO36 (VP)
  Indicadores:
    LED verde GPIO14 = todo normal      LED rojo GPIO13 = alerta (parpadea=warning, fijo=critical)
    LED azul  GPIO12 = red/MQTT         Buzzer GPIO23   = alarma sonora

  Los umbrales son REFERENCIALES (validar con DS 024-2016-EM).
  Temperatura, ritmo cardiaco y bateria se simulan en el firmware.
*/
#include <Arduino.h>
#include <WiFi.h>
#include <PubSubClient.h>
#include <time.h>

// ======================= CONFIGURACION =======================
// 0 = broker publico de prueba (Velxio-GUEST, sin TLS)
// 1 = AWS IoT Core (TLS 8883 con certificados; sin probar en el emulador)
#define USE_AWS_IOT 0

const char* WIFI_SSID = "Velxio-GUEST";   // AP abierto que ofrece el emulador

#if USE_AWS_IOT
  #include <WiFiClientSecure.h>
  const char* MQTT_HOST = "REEMPLAZA-ats.iot.us-east-1.amazonaws.com";  // terraform output iot_endpoint
  const uint16_t MQTT_PORT = 8883;
  const char* MQTT_CLIENT_ID = "shp-edge-01";  // debe coincidir con el nombre del "thing"
  const char AWS_CA[]   = "-----BEGIN CERTIFICATE-----\nPEGA AQUI Amazon Root CA 1\n-----END CERTIFICATE-----\n";
  const char AWS_CERT[] = "-----BEGIN CERTIFICATE-----\nPEGA AQUI EL CERTIFICADO DEL DISPOSITIVO\n-----END CERTIFICATE-----\n";
  const char AWS_KEY[]  = "-----BEGIN RSA PRIVATE KEY-----\nPEGA AQUI LA LLAVE PRIVADA\n-----END RSA PRIVATE KEY-----\n";
  WiFiClientSecure net;
#else
  const char* MQTT_HOST = "broker.hivemq.com";  // publico: no envies datos reales
  const uint16_t MQTT_PORT = 1883;
  const char* MQTT_CLIENT_ID = "minesafe-wearable-23b8c1e9";
  WiFiClient net;
#endif
PubSubClient mqtt(net);

const char* DEVICE_ID = "23b8c1e9-3924-46de-beb1-3b9046685257";
const char* WORKER_ID = "a12b34cd-5678-4abc-9def-1234567890ab";
const char* ZONE      = "Mina";
const float LATITUDE  = -15.350421f;
const float LONGITUDE = -75.149832f;

const unsigned long PUBLISH_MS = 10000;   // el wearable real envia cada 10 s
const unsigned long SAMPLE_MS  = 500;     // lectura de sensores e indicadores
const unsigned long MIN_GAP_MS = 2000;    // minimo entre envios por cambio de estado
const time_t BASE_EPOCH = 1792636200;     // 2026-10-22T02:30:00Z (respaldo si no hay NTP)

// ======================= PINES =======================
const int PIN_O2 = 32, PIN_CO = 33, PIN_H2S = 34, PIN_LEL = 35, PIN_CO2 = 39, PIN_NO2 = 36;
const int LED_OK = 14, LED_ALERT = 13, LED_NET = 12, BUZZER = 23;

// Fondo de escala de cada potenciometro (0..4095 del ADC)
const float O2_MAX = 25.0f;     // %vol
const float CO_MAX = 100.0f;    // ppm
const float H2S_MAX = 50.0f;    // ppm
const float LEL_MAX = 100.0f;   // %LEL
const float CO2_MAX = 15000.0f; // ppm
const float NO2_MAX = 10.0f;    // ppm

// ======================= ESTADO =======================
struct Reading {
  float o2, co, h2s, lel, co2, no2;
};

Reading cur = {20.9f, 0, 0, 0, 420, 0};
float temperature = 26.4f;
int heartRate = 82;
float battery = 87.0f;
int level = 0;                 // 0 ok, 1 warning, 2 critical
int lastPublishedLevel = 0;
unsigned long lastSample = 0, lastPublish = 0, lastWifiTry = 0, lastMqttTry = 0, lastBeep = 0;
bool blinkState = false;
const char* LEVEL_NAME[] = {"ok", "warning", "critical"};

// ======================= UTILIDADES =======================
float readAdc(int pin) {
  long sum = 0;
  for (int i = 0; i < 10; i++) {
    sum += analogRead(pin);
    delay(2);
  }
  return sum / 10.0f;
}

float jitter(float value, float amp, float lo, float hi) {
  float v = value + (random(-100, 101) / 100.0f) * amp;
  if (v < lo) v = lo;
  if (v > hi) v = hi;
  return v;
}

void readSensors() {
  cur.o2  = jitter(readAdc(PIN_O2)  / 4095.0f * O2_MAX,  0.02f, 0, O2_MAX);
  cur.co  = jitter(readAdc(PIN_CO)  / 4095.0f * CO_MAX,  0.10f, 0, CO_MAX);
  cur.h2s = jitter(readAdc(PIN_H2S) / 4095.0f * H2S_MAX, 0.05f, 0, H2S_MAX);
  cur.lel = jitter(readAdc(PIN_LEL) / 4095.0f * LEL_MAX, 0.10f, 0, LEL_MAX);
  cur.co2 = jitter(readAdc(PIN_CO2) / 4095.0f * CO2_MAX, 5.0f,  0, CO2_MAX);
  cur.no2 = jitter(readAdc(PIN_NO2) / 4095.0f * NO2_MAX, 0.01f, 0, NO2_MAX);
}

// Umbrales referenciales: CO 25/50, H2S 10/20, O2 bajo 19.5/18 (igual que el motor de reglas);
// LEL 10/20 %, CO2 5000/10000 ppm, NO2 1/5 ppm.
int evaluate(const Reading& r) {
  int lv = 0;
  if (r.co >= 25 || r.h2s >= 10 || r.o2 <= 19.5f || r.lel >= 10 || r.co2 >= 5000 || r.no2 >= 1) lv = 1;
  if (r.co >= 50 || r.h2s >= 20 || r.o2 <= 18.0f || r.lel >= 20 || r.co2 >= 10000 || r.no2 >= 5) lv = 2;
  return lv;
}

void beep(int ms) {            // onda cuadrada de ~2 kHz
  for (int i = 0; i < ms * 2; i++) {
    digitalWrite(BUZZER, HIGH);
    delayMicroseconds(250);
    digitalWrite(BUZZER, LOW);
    delayMicroseconds(250);
  }
}

void isoTime(char* out, size_t n) {
  time_t now = time(nullptr);
  if (now < 1700000000) now = BASE_EPOCH + (time_t)(millis() / 1000);
  struct tm t;
  gmtime_r(&now, &t);
  strftime(out, n, "%Y-%m-%dT%H:%M:%SZ", &t);
}

// Signos vitales simulados: el pulso sube cuando hay alerta
void updateVitals() {
  temperature = jitter(temperature, 0.1f, 22.0f, 40.0f);
  int target = (level == 2) ? 125 : (level == 1) ? 105 : 82;
  if (heartRate < target) heartRate += random(0, 4);
  else if (heartRate > target) heartRate -= random(0, 4);
  heartRate += random(-1, 2);
  if (heartRate < 55) heartRate = 55;
  if (heartRate > 160) heartRate = 160;
  battery -= 0.1f;             // ~1 % cada 100 s
  if (battery < 0) battery = 0;
}

// ======================= RED =======================
void connectWifi() {
  lastWifiTry = millis();
  WiFi.begin(WIFI_SSID);
}

void connectMqtt() {
  lastMqttTry = millis();
  Serial.printf("MQTT: conectando a %s:%u ... ", MQTT_HOST, MQTT_PORT);
  if (mqtt.connect(MQTT_CLIENT_ID)) {
    Serial.println("OK");
  } else {
    Serial.printf("fallo (estado %d)\n", mqtt.state());
  }
}

bool publishReading() {
  char topic[96], when[24], payload[640];
  snprintf(topic, sizeof(topic), "shp/mina/wearable/%s", DEVICE_ID);
  isoTime(when, sizeof(when));
  snprintf(payload, sizeof(payload),
    "{\"time\":\"%s\",\"device_id\":\"%s\",\"worker_id\":\"%s\",\"zone\":\"%s\","
    "\"latitude\":%.6f,\"longitude\":%.6f,\"battery\":%d,"
    "\"gas_o2\":%.2f,\"gas_co\":%.2f,\"gas_h2s\":%.2f,\"gas_lel\":%.1f,\"gas_co2\":%.1f,\"gas_no2\":%.2f,"
    "\"temperature\":%.1f,\"heart_rate\":%d,\"status\":\"%s\"}",
    when, DEVICE_ID, WORKER_ID, ZONE, LATITUDE, LONGITUDE, (int)(battery + 0.5f),
    cur.o2, cur.co, cur.h2s, cur.lel, cur.co2, cur.no2,
    temperature, heartRate, LEVEL_NAME[level]);

  Serial.println(payload);
  if (!mqtt.connected()) {
    Serial.println("  (sin conexion MQTT: no se envio)");
    return false;
  }
  bool ok = mqtt.publish(topic, payload);
  Serial.println(ok ? "  -> publicado" : "  -> ERROR al publicar");
  lastPublish = millis();
  lastPublishedLevel = level;
  return ok;
}

// ======================= INDICADORES =======================
void updateIndicators() {
  unsigned long now = millis();
  digitalWrite(LED_OK, level == 0 ? HIGH : LOW);

  if (level == 0) {
    digitalWrite(LED_ALERT, LOW);
  } else if (level == 1) {
    blinkState = !blinkState;                       // parpadeo lento
    digitalWrite(LED_ALERT, blinkState ? HIGH : LOW);
    if (now - lastBeep > 5000) { beep(60); lastBeep = now; }
  } else {
    digitalWrite(LED_ALERT, HIGH);                  // fijo + pitido continuo
    beep(120);
    lastBeep = now;
  }

  if (WiFi.status() != WL_CONNECTED) {
    digitalWrite(LED_NET, (now / 250) % 2 ? HIGH : LOW);   // parpadeo rapido: sin WiFi
  } else if (!mqtt.connected()) {
    digitalWrite(LED_NET, (now / 1000) % 2 ? HIGH : LOW);  // parpadeo lento: sin MQTT
  } else {
    digitalWrite(LED_NET, HIGH);                           // fijo: conectado
  }
}

// ======================= SETUP / LOOP =======================
void setup() {
  Serial.begin(115200);
  analogReadResolution(12);
  pinMode(LED_OK, OUTPUT);
  pinMode(LED_ALERT, OUTPUT);
  pinMode(LED_NET, OUTPUT);
  pinMode(BUZZER, OUTPUT);
  int adcPins[] = {PIN_O2, PIN_CO, PIN_H2S, PIN_LEL, PIN_CO2, PIN_NO2};
  for (int p : adcPins) pinMode(p, INPUT);

  Serial.println("=== MineSafe wearable emulado ===");
  Serial.printf("Dispositivo: %s\n", DEVICE_ID);

#if USE_AWS_IOT
  net.setCACert(AWS_CA);
  net.setCertificate(AWS_CERT);
  net.setPrivateKey(AWS_KEY);
#endif
  mqtt.setServer(MQTT_HOST, MQTT_PORT);
  mqtt.setBufferSize(1024);          // el JSON supera los 256 bytes por defecto

  WiFi.mode(WIFI_STA);
  connectWifi();
  unsigned long t0 = millis();
  while (WiFi.status() != WL_CONNECTED && millis() - t0 < 20000) {
    delay(300);
    Serial.print(".");
  }
  if (WiFi.status() == WL_CONNECTED) {
    Serial.printf("\nWiFi OK, IP %s\n", WiFi.localIP().toString().c_str());
    configTime(0, 0, "pool.ntp.org", "time.google.com");
  } else {
    Serial.println("\nWiFi sin conexion; sigo intentando en segundo plano");
  }
}

void loop() {
  unsigned long now = millis();

  if (WiFi.status() != WL_CONNECTED) {
    if (now - lastWifiTry > 10000) connectWifi();
  } else if (!mqtt.connected()) {
    if (now - lastMqttTry > 5000) connectMqtt();
  } else {
    mqtt.loop();
  }

  if (now - lastSample >= SAMPLE_MS) {
    lastSample = now;
    readSensors();
    level = evaluate(cur);
    updateIndicators();
    // Si cambia el estado, se avisa de inmediato sin esperar los 10 s
    if (level != lastPublishedLevel && now - lastPublish >= MIN_GAP_MS) {
      updateVitals();
      publishReading();
    }
  }

  if (now - lastPublish >= PUBLISH_MS) {
    updateVitals();
    publishReading();
  }
}
