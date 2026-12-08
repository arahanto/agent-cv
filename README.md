# Agent CV: Tomasz Kaczyński

Agent AI, który odpowiada na pytania o moje CV, doświadczenie, projekty i ograniczenia. Gdy czegoś nie wie, mówi to wprost.
Zbudowany jako zadanie rekrutacyjne, z agentem kodującym AI (Claude Code): ja ustalałem wymagania, architekturę i limity, sprawdzałem kod i testowałem.

- Czat: https://cv.tomasz-kaczynski.workers.dev/ (wymaga kodu dostępu)
- Dokumentacja API: https://cv.tomasz-kaczynski.workers.dev/docs, schemat OpenAPI: `/openapi.json`

## Architektura

```
przeglądarka / agent AI
        │ HTTPS
        ▼
Cloudflare Worker (src/index.js)
  1. limit na IP (30/min, blokada po 10 złych tokenach)
  2. token Bearer (skrót SHA-256, data ważności, można unieważnić)
  3. limit na token (10/min, 300/dobę)
  4. budżet kosztów sprawdzany PRZED modelem (1 USD/dobę, 3 USD łącznie)
  5. Claude Haiku 5.5, bez narzędzi, całe CV w prompcie
  6. filtr odpowiedzi (kanarek, wzorce kluczy, fragmenty instrukcji)
        │
        ▼
Durable Object "Guard" (SQLite): liczniki, budżet, historia rozmów, log
```

- `src/index.js`: Worker (routing, autoryzacja, wywołanie modelu, filtr odpowiedzi, OpenAPI) i Durable Object `Guard`.
- `src/knowledge.md`: jedyne źródło faktów agenta. **Nie ma go w repozytorium** (to prywatne CV). Przykład: `src/knowledge.example.md`.
- `public/`: czat (HTML/JS/CSS, bez zewnętrznych skryptów), strona dokumentacji, nagłówki bezpieczeństwa (`_headers`, CSP).
- `tests/run_tests.py`: testy z zewnątrz (zgodność z CV, „nie wiem”, prompt injection, autoryzacja, limity).

## Decyzje

| Decyzja | Odrzucona alternatywa | Dlaczego |
|---|---|---|
| Całe CV w prompcie | RAG z bazą wektorową | CV ma ok. 4 tys. tokenów. Model widzi wszystkie fakty, więc łatwiej mówi „nie wiem” zamiast zgadywać. |
| Cloudflare Workers | własny serwer VPS | Izolacja od innych projektów, HTTPS i skalowanie bez utrzymywania serwera. |
| Budżet w Durable Object, sprawdzany przed wywołaniem | liczenie po fakcie / magazyn KV | Jeden spójny licznik dla całego świata. Najgorszy możliwy koszt pytania jest rezerwowany z góry, więc limitu nie da się przekroczyć. |
| Własne tokeny dla odbiorców | udostępnienie klucza do modelu | Odbiorca dostaje dostęp tylko do aplikacji, z datą ważności i limitami. W konfiguracji leży tylko skrót tokenu. |

## Ochrona przed prompt injection
Model nie ma narzędzi ani sekretów w kontekście, więc nawet oszukany nie może niczego wykonać ani wyciągnąć. Pytanie jest oznaczane jako niezaufane (`<pytanie>`, usuwanie prób zamknięcia znacznika), historię rozmowy trzyma serwer (klient nie podrobi odpowiedzi agenta), a odpowiedź przechodzi przez filtr wycieku: losowy kanarek z instrukcji, fragmenty instrukcji, ciągi podobne do kluczy.

## Uruchomienie

```bash
npm install
cp src/knowledge.example.md src/knowledge.md      # wpisz fakty z CV
npx wrangler secret put ANTHROPIC_API_KEY
npx wrangler secret put TOKENS                    # [{"name":"firma","sha256":"<sha256 tokenu>","active":true,"expires":"2027-01-10"}]
npx wrangler deploy
```

Skrót tokenu: `printf '%s' 'tk_...' | sha256sum`. Unieważnienie: `"active": false` w `TOKENS` i ponowne `wrangler secret put TOKENS`.
Limity i ceny modelu są w `wrangler.jsonc` (`vars`).

## Testy

```bash
MKM_URL=https://cv.tomasz-kaczynski.workers.dev MKM_TOKEN_FILE=plik_z_tokenem python3 tests/run_tests.py raport.md
```

Pytania o fakty z CV czyta z `tests/cases.json` (prywatny), a gdy go nie ma, z `tests/cases.example.json`. `MKM_SKIP_RATE=1` pomija test limitu minutowego.

## Czego brakuje
- Serwera MCP (byłby drugim wejściem do tej samej logiki).
- Unieważnienie tokenu wymaga zmiany sekretu i wdrożenia (ok. 30 s), nie ma panelu.
- Brak automatycznej oceny jakości odpowiedzi na dużym zestawie pytań.
