#!/usr/bin/env node
// Sperrt Pinch-Zoom und Doppeltipp-Zoom im WKWebView der Bonlito-App.
// react-native-webview 14 bietet dafür keinen Prop, deshalb wird die
// ScrollView-Konfiguration beim npm-ci-Lauf (postinstall) einmalig gepatcht.
// Der Patch ist idempotent und bricht ab, wenn die erwartete Stelle fehlt.
const fs = require("node:fs");
const path = require("node:path");

const datei = path.join(
  __dirname,
  "..",
  "node_modules",
  "react-native-webview",
  "apple",
  "RNCWebViewImpl.m",
);

if (!fs.existsSync(datei)) {
  console.error("[patch-webview] RNCWebViewImpl.m nicht gefunden:", datei);
  process.exit(1);
}

let quelle = fs.readFileSync(datei, "utf8");

if (quelle.includes("Bonlito: Pinch-Zoom")) {
  console.log("[patch-webview] bereits gepatcht");
  process.exit(0);
}

const anker = "    _webView.scrollView.delegate = self;\n";
if (!quelle.includes(anker)) {
  console.error("[patch-webview] Ankerstelle nicht gefunden – react-native-webview-Version prüfen");
  process.exit(1);
}

const einschub = [
  anker,
  "    // Bonlito: Pinch-Zoom im WKWebView komplett sperren.",
  "    _webView.scrollView.pinchGestureRecognizer.enabled = NO;",
  "    _webView.scrollView.minimumZoomScale = 1.0;",
  "    _webView.scrollView.maximumZoomScale = 1.0;",
  "    _webView.scrollView.bouncesZoom = NO;",
  "",
].join("\n");

quelle = quelle.replace(anker, einschub);
fs.writeFileSync(datei, quelle);
console.log("[patch-webview] Pinch-Zoom in RNCWebViewImpl.m gesperrt");
