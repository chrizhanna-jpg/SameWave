#!/usr/bin/env node
/** Grep an exported Hermes bundle for baked EXPO_PUBLIC / API host strings. */
import { readFileSync, readdirSync } from "node:fs";
import path from "node:path";

const dist = process.argv[2] ?? path.join(process.cwd(), "dist");
const platform = process.argv[3] ?? "android";
const dir = path.join(dist, "_expo/static/js", platform);
const hbc = readdirSync(dir).find((f) => f.endsWith(".hbc"));
if (!hbc) {
  console.error("No .hbc in", dir);
  process.exit(1);
}
const buf = readFileSync(path.join(dir, hbc));
const text = buf.toString("latin1");
const needles = [
  "samewave.onrender.com",
  "pk_test_a25vd2luZy",
  "127.0.0.1:8081",
  "EXPO_PUBLIC_API_URL",
];
for (const n of needles) {
  console.log(`${n}: ${text.includes(n)}`);
}