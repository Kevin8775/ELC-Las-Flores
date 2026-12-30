import test from "node:test";
import assert from "node:assert/strict";
import { formatDate, formatDateTime, formatMoney } from "../src/lib/format.ts";

test("formatMoney formatea números con el locale es-NI", () => {
  assert.equal(formatMoney(1250), "C$ 1,250");
  assert.equal(formatMoney(0), "C$ 0");
  assert.equal(formatMoney(1250.5), "C$ 1,250.5");
});

test("formatMoney acepta el string Decimal de Prisma", () => {
  assert.equal(formatMoney("125"), "C$ 125");
  assert.equal(formatMoney("500.75"), "C$ 500.75");
});

test("formatMoney no revienta con valores inválidos", () => {
  assert.equal(formatMoney(null), "C$ 0");
  assert.equal(formatMoney(undefined), "C$ 0");
  assert.equal(formatMoney("no-numero"), "C$ 0");
  assert.equal(formatMoney(NaN), "C$ 0");
});

test("formatDate devuelve '—' para vacío o fecha inválida", () => {
  assert.equal(formatDate(null), "—");
  assert.equal(formatDate(undefined), "—");
  assert.equal(formatDate(""), "—");
  assert.equal(formatDate("no-es-fecha"), "—");
});

test("formatDate formatea fechas válidas", () => {
  // Fecha local (mediodía) para no depender de la zona horaria del runner.
  const fecha = new Date(2026, 0, 15, 12, 0, 0);
  const salida = formatDate(fecha);
  assert.match(salida, /15/);
  assert.match(salida, /2026/);
  // Acepta Date, string ISO y timestamp.
  assert.equal(formatDate(fecha.toISOString()), salida);
  assert.equal(formatDate(fecha.getTime()), salida);
});

test("formatDate respeta las opciones personalizadas", () => {
  const salida = formatDate(new Date("2026-01-15T12:00:00Z"), {
    year: "numeric",
    month: "long",
    day: "numeric",
  });
  assert.match(salida, /enero/);
  assert.match(salida, /2026/);
});

test("formatDateTime incluye hora y minuto", () => {
  const salida = formatDateTime("2026-01-15T09:30:00");
  assert.match(salida, /09:30/);
  assert.equal(formatDateTime(null), "—");
});
