# animus-subject-worldbank-countries

World Bank country metadata subject backend plugin for Animus.

This plugin reads the official World Bank Indicators API country endpoint and exposes countries and aggregate economies as `worldbank.country` subjects.

## Install

```sh
animus plugin install launchapp-dev/animus-subject-worldbank-countries
```

## Use

```sh
animus subject list --kind worldbank.country --limit 5 --json
```

```sh
animus subject get --kind worldbank.country --id worldbank.country:ABW --json
```

## Configuration

- `WORLDBANK_COUNTRIES_API_URL`: optional World Bank API base URL. Defaults to `https://api.worldbank.org/v2`.
- `WORLDBANK_COUNTRIES_REGION`: optional region filter by id, iso2code, or exact region name.
- `WORLDBANK_COUNTRIES_INCOME_LEVEL`: optional income-level filter by id, iso2code, or exact income-level name.
- `WORLDBANK_COUNTRIES_LENDING_TYPE`: optional lending-type filter by id, iso2code, or exact lending-type name.
- `WORLDBANK_COUNTRIES_LOCAL_QUERY`: optional local text query applied to countries after fetch.
- `WORLDBANK_COUNTRIES_LIMIT`: optional maximum country count from 1 to 1000. Defaults to 100.

## Source

- World Bank Indicators API documentation: https://datahelpdesk.worldbank.org/knowledgebase/articles/889392-about-the-indicators-api-documentation
- World Bank basic call structures: https://datahelpdesk.worldbank.org/knowledgebase/articles/898581-api-basic-call-structures
- Country endpoint: https://api.worldbank.org/v2/country?format=json&per_page=5
