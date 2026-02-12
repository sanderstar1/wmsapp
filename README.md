# WMS App

Simple SAPUI5 web application served as a static site. The app shows an Esri map with a PDOK WMS layer.

## Requirements

- Python 3

## Run locally

```bash
./start.sh
```

Then open http://localhost:8000/ in your browser.

## Project structure

- `start.sh` - Starts a local static server on port 8000.
- `webapp/` - SAPUI5 application source (views, controllers, assets).

## Notes

- UI5 resources are loaded from `https://ui5.sap.com`.
