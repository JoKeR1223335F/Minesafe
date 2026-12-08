/*
 * Firmware de prueba serial para el montaje local Uno + COMPIM.
 * Emite datos SINTETICOS, no lecturas de sensores, cada 2 s a 9600/8N1.
 * Uno TX/D1 -> RXD de COMPIM; puerto COM5 (o COM3 del par disponible).
 * Python recibe por COM6 (o COM4) y agrega UUID, unidades y timestamp UTC.
 *
 * No cargar este ELF en el banco ESP8266: su UART utiliza protocolo Bridge.
 * Este archivo requiere el esquema Uno + COMPIM indicado en docs/REVISION.md.
 */
#include <Arduino.h>

uint8_t sequence = 0;

void setup() {
  Serial.begin(9600);
  pinMode(8, OUTPUT);   // Verde: Tabla de conexiones.md
  pinMode(9, OUTPUT);   // Amarillo
  pinMode(10, OUTPUT);  // Rojo
  pinMode(11, OUTPUT);  // Buzzer activo mediante NPN
}

void loop() {
  uint8_t phase = sequence % 9;
  digitalWrite(8, phase < 4);
  digitalWrite(9, phase >= 4 && phase < 7);
  digitalWrite(10, phase >= 7);
  digitalWrite(11, phase >= 7);
  if (phase < 4) {
    Serial.println(F("{\"o2\":20.8,\"co\":4,\"h2s\":0.3,\"lel\":1,"
                     "\"co2\":1475,\"no2\":0.1,\"gas_temperature\":35.5,"
                     "\"ambient_temperature\":25.5,\"heart_rate\":78}"));
  } else if (phase < 7) {
    Serial.println(F("{\"o2\":19.0,\"co\":30,\"h2s\":6.5,\"lel\":12,"
                     "\"co2\":6000,\"no2\":0.8,\"gas_temperature\":42.0,"
                     "\"ambient_temperature\":28.0,\"heart_rate\":92}"));
  } else {
    Serial.println(F("{\"o2\":17.5,\"co\":60,\"h2s\":12.0,\"lel\":25,"
                     "\"co2\":32000,\"no2\":2.0,\"gas_temperature\":55.0,"
                     "\"ambient_temperature\":31.0,\"heart_rate\":110}"));
  }
  sequence = (sequence + 1) % 9;
  delay(2000);
}
