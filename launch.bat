@echo off
cd /d "D:\PROJECT - FullStack Developer\PROGRESS\VYAPARA POS Windows Desktop hybird"
start "" cmd /k "set ELECTRON_ENTRY=apps/desktop/out/main/main.js & npm run electron:dev"
