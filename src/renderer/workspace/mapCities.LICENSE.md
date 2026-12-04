# GeoNames city data

The city search index in `mapCities.json` is derived from the [GeoNames Gazetteer](https://www.geonames.org/). GeoNames distributes its data under the [Creative Commons Attribution 4.0 International license](https://creativecommons.org/licenses/by/4.0/).

The index uses the December 4, 2026 snapshots of [`cities5000.zip`](https://download.geonames.org/export/dump/cities5000.zip) and [`admin1CodesASCII.txt`](https://download.geonames.org/export/dump/admin1CodesASCII.txt). GeoNames includes places with more than 5,000 inhabitants and first-order administrative seats. See the [gazetteer field definitions](https://download.geonames.org/export/dump/readme.txt).

Each generated city row contains the name, coordinates in longitude and latitude order, a reference to the country and first-order administrative area, and optional alternate names. The index retains alternate names that use Latin or Cyrillic characters, removes duplicates after normalization, and orders cities by decreasing reported population with ties broken by GeoNames ID.
