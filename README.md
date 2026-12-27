# LB Games: Commercial Law as Play

**Nine practice games built from a university Commercial Law course, where every answer shows the article of the Salvadoran Commercial Code that supports it. Live at [lbgames.online](https://lbgames.online/).**

*Caso de estudio de una plataforma de práctica gamificada para Derecho Mercantil. Resumen en español al final.*

Designed and built by Roberto Calderón, lawyer and Commercial Law II lecturer. Published under the brand of my practice, Legal Boutique ("LB").

![Home screen](capturas/01-inicio.jpg)

## The problem

Commercial law students memorise definitions but struggle with three things that matter in practice: knowing **which article** governs a fact, knowing **whether a rule is still in force**, and making **decisions in sequence** as a case develops. Slides and multiple-choice exams test recall, not those skills. Generic quiz tools do not help either: they do not know the law, and their feedback says "wrong" without saying why.

## What I built

A single-page web app with nine games, filterable by course unit (I to V):

| Game | Skill it trains | Content |
| --- | --- | --- |
| Crossword, Word search, Memory, Guess the term | Legal vocabulary, each term tied to its article | 56 terms with clue and legal basis; every game is generated fresh |
| Put the steps in order | Procedure as the law sets it out | 5 procedures (forming a sole-proprietor LLC, the life of a bill of exchange, from insolvency to rehabilitation, replacing a registered security, time limits) |
| Rapid round | Recall under time pressure, with streak scoring | 150 questions, 40 seconds each |
| Which article applies? | Mapping a short fact to the governing rule | 74 facts, four candidate provisions each |
| Escalating case | Sequential legal decisions as counsel | 5 cases, 19 decision points, one case per unit |
| Validity challenge | Is the rule in force, repealed, or alive only by transitional extension? | 15 rules |

**Every answer, right or wrong, shows its legal basis and a one-line explanation.** That feedback is the core of the design: the game teaches where the rule lives, not just which option was correct.

![Validity challenge: the answer shows its legal basis](capturas/03-vigencia-fundamento.jpg)

## How it works

- **One question bank, one schema.** All content lives in a structured bank (JSON) with five collections: questions, validity items, cases, glossary and sequences. Each item carries its unit, topic, difficulty, source lecture, correct answer, **legal basis**, explanation, and two review fields: `verificado` (date it was checked against the statute) and `revision_docente` (teacher approval status).
- **A review loop outside the code.** The same bank is exported to a spreadsheet where each row is marked *approved / correct / discard*. The site is then regenerated with approved items only. The lawyer decides what reaches students; the code just carries the decision.
- **Static and private by design.** No server, no database, no sign-up: the only thing stored is the best score, in the browser's own storage. It runs on a phone in class. In this repository the engine (`app.js`) and the bank (`banco/*.json`) are separate files, so the same engine can run any bank that follows the schema.
- **Two ways to deploy.** Static hosting on Netlify (the live version), and a WordPress plugin package that renders the games full-screen from a `[lb_juegos]` shortcode and pulls each game's illustration from the media library.

```text
course materials ──► item bank (JSON) ──► review spreadsheet ──► approved items ──► single-file site
                         ▲                      │
                         └──── corrections ◄────┘
```

## Run it and check a bank

```bash
python -m http.server 8000          # then open http://localhost:8000
python herramientas/validar_banco.py banco/banco-muestra.json --avisos
python herramientas/validar_banco.py banco.json --exportar-aprobados banco-aprobado.json
python -m unittest discover herramientas
```

The validator enforces [`banco/esquema.json`](banco/esquema.json) and adds rules a schema cannot express: every item cites an article or decree (never a whole code), ids are unique across the bank, each case step has exactly one right answer, and the crossword word matches its term. It also measures the answer-length bias and warns item by item. On the full pilot bank it reports 0 errors and the same 86 of 150 found in the manual review. `--exportar-aprobados` writes a copy with only the items a teacher marked `aprobada`: that file, and nothing else, is what should reach students.

| Path | What it is |
| --- | --- |
| `index.html` | Page shell and styles; loads the bank, then the engine |
| `app.js` | The nine games: crossword and word-search generators, memory, guess, ordering, timed rounds, escalating cases, validity challenge |
| `banco/banco-muestra.json` | 30-item sample bank that makes all nine games playable |
| `banco/esquema.json` | JSON Schema for any bank |
| `herramientas/` | Validator, approved-items export and 12 tests (standard library only) |

![Game picker](capturas/02-juegos.jpg)

## Verification: the part that took the longest

The bank was drafted with an AI model from my own lecture materials, and then every item was cross-checked against the text of the Commercial Code and the other laws in the course. Two kinds of findings came out of that check, and both were logged in a separate *Verification* sheet instead of being silently fixed:

1. **Where my slides and the Code disagreed.** Five places, among them a protest deadline that the Code counts in business days, an endorsement type the Code names differently and restricts, and an obligation the Code describes as *depositing* financial statements, not *registering* them. In each case the game follows the statute and the slide was flagged for correction.
2. **A flaw in the bank itself.** In 86 of the 150 questions the correct option was also the longest one, a cue an attentive student can exploit. It is flagged for the teacher review, where the fix is to shorten the right answer or lengthen a distractor.

**Exam answer keys were deliberately excluded** from the source material, so no assessment question is exposed through the game.

![Escalating case: choose the case file](capturas/04-caso-en-escalada.jpg)

## Status and honest limits

- **Pilot.** Every item has been checked against the statute; teacher approval of each item is still in progress, and the site says so on every screen ("practice material under teaching review; the official text prevails").
- **Course material.** All the content (questions, cases, glossary, procedures and validity items) is course material I prepared for my Commercial Law II classes.
- **Sample bank only.** This repository ships a 30-item sample, chosen so that no sample question shows the answer-length bias, because the full bank is waiting for teacher approval. Once items are approved, the export above produces the bank to publish.
- **AI-assisted.** The first draft of the bank, the game code, the cover video and the illustrations were produced with AI tools. Selecting the sources, checking every citation, setting the review rules and deciding what stays was my work.
- **Licenses.** Code under the MIT License ([LICENSE](LICENSE)); the sample bank's legal content under CC BY-NC 4.0 ([banco/LICENCIA.md](banco/LICENCIA.md)).

## What comes next

- **Live class mode:** a PIN to join and a shared leaderboard, which needs a real-time backend.
- **Teacher dashboard:** approve or edit items in the browser instead of in a spreadsheet.
- **Reuse:** the schema is course-agnostic; the same pipeline can turn any statute-based course into practice games.

## Why it matters for legal engineering

It is the full loop of a legal knowledge product: structure legal content into a schema, attach the authority to every item, build a review workflow where a lawyer approves what ships, keep personal data out, and deploy something people actually use on their phones.

![Crossword](capturas/05-crucigrama.jpg)

## Disclaimer

Practice material for a university course, not legal advice. Legal statements reflect Salvadoran law as reviewed in 2026; check the law in force before relying on them.

---

## Resumen en español

**LB Games** es una plataforma de práctica para Derecho Mercantil II con nueve juegos: crucigrama, sopa de letras, memoria, adivina el término, ordena los pasos, ronda rápida, ¿qué artículo aplica?, caso en escalada y desafío de vigencia. Se puede filtrar por unidad y está en línea en [lbgames.online](https://lbgames.online/).

Lo central del diseño es que **cada respuesta trae su artículo** y una explicación breve, aunque el estudiante falle. El banco tiene 150 preguntas, 15 normas de vigencia, 5 casos con 19 decisiones, 56 términos y 5 procedimientos. Cada ítem lleva su fundamento, la fecha en que se cotejó con la norma y el estado de la revisión docente.

El banco se redactó con IA a partir de mis materiales de clase y se cotejó ítem por ítem con el Código de Comercio. Ese cotejo encontró cinco diferencias entre mis diapositivas y el Código, y un sesgo en el banco (en 86 de 150 preguntas la opción correcta era la más larga). Todo quedó registrado para la revisión docente. No se usaron claves de examen.

El sitio es un solo archivo HTML, sin servidor, sin registro y sin datos personales. Está publicado en Netlify y también existe como plugin de WordPress. Es un piloto: la aprobación docente de cada ítem sigue en curso. Todo el contenido es material de cátedra que preparé para mis clases de Derecho Mercantil II. Este repositorio trae el motor de los nueve juegos con un banco de muestra de 30 ítems, el esquema del banco y un validador con pruebas que exige fundamento en cada ítem, mide el sesgo de longitud y exporta solo los ítems aprobados.

Diseño y desarrollo: Roberto Calderón, abogado y docente de Derecho Mercantil II. Publicado con la marca de mi despacho, Legal Boutique.
