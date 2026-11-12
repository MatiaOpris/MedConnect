# Refinement Sprint 3: Împărțire Taskuri, Estimări și Cale de Urgență (#117)

**Proiect:** MedConnect  
**Sprint:** Sprint 2 ➔ Pregătire pentru Sprint 3  
**Responsabil:** Matia Opris (PM / Scrum Master)  
**Obiectiv Sprint 3:** „Fluxul clinic complet: programare ➔ confirmare ➔ video ➔ notițe și recomandări”.  

---

## 1. Contextul și Misiunea Sprintului 3

Sprintul 3 este sprintul decisiv pentru **Primul Demo (MVP de 5 zile)**. La finalul acestui sprint, echipa trebuie să poată demonstra întregul traseu clinic al unui pacient și al unui medic, fără blocaje și fără date fictive introduse manual în timpul prezentării.

Pentru a ne asigura că totul încape în cele 2 zile alocate Sprintului 3 (Z4–Z5), taskurile complexe au fost împărțite (split) în:
1. **Traseul principal de demo (S3):** Funcționalitatea minimă necesară pentru ca filmul de prezentare să curgă perfect.
2. **Extensii și stabilizări (S4):** Funcționalități secundare (anulare/reprogramare, remindere automate pe cron, teste pe mobil), amânate după demo.

---

## 2. Matricea de Împărțire a Taskurilor (Task Splitting)

| Nr. Orig | Păstrat în S3 (Demo) | Puncte | Responsabil | Mutat în S4 (După Demo) | Puncte S4 | Justificare / Detalii |
| :--- | :--- | :---: | :--- | :--- | :---: | :--- |
| **#19** | **#19:** Creare programare, prevenire suprapuneri (constrângere DB + tranzacție) | 3 (L) | Măluțan | — | — | Baza programărilor. Constrângerea PostgreSQL GiST garantează lipsa conflictelor orare. |
| **#30** | **#30a:** Notițe consultație, diagnostic și recomandări vizibile pacientului (model + API) | 3 (L) | Marchiș | **#30b:** Stabilizare programări și cazuri limită | 1 (S) | S-a comasat câmpul `recommendations` (#38) direct în #30, oferind medicului formular complet. |
| **#20** | **#20a:** Confirmare / refuz programare (logică și permisiuni) | 1 (S) | Bene | **#20b:** Anulare și reprogramare (logică și permisiuni) | 2 (M) | În demo arătăm doar fluxul fericit (confirmare); anularea și reprogramarea nu sunt pe traseu. |
| **#22** | **#22a:** UI calendar pacient și creare programare | 3 (L) | Tătar | **#22b:** UI anulare și reprogramare | 1 (S) | Pacientul alege slotul și confirmă; ecranul de reprogramare se face ulterior. |
| **#28** | **#28a:** Email de confirmare a programării | 1 (S) | Bene | **#28b:** Remindere automate 24h și 1h (job programat) | 2 (M) | Trimiterea unui email imediat la confirmare este suficientă pentru demo; joburile cron trec în S4. |
| **#34** | **#34a:** Acces în cameră doar pentru participanții programării (securitate token) | 1 (S) | Marchiș | **#34b:** Stabilitate WebRTC și teste de anduranță | 2 (M) | Verificarea tokenului că aparține fie pacientului, fie medicului programării. |
| **#33** | **#33a:** UI intrare în videoconsultație (pacient + medic) | 2 (M) | Isac | **#33b:** Testare responsivă pe dispozitive mobile | 1 (S) | Demo-ul se filmează pe desktop; optimizarea specifică pe ecrane mobile de telefon rămâne pentru S4. |
| **#113 & #25** | Generare cameră unică per programare & integrare backend | 5 (2+3) | Bochiș | — | — | Fiecare programare confirmată online primește un URL unic securizat în Daily.co. |
| **#23 & #32** | UI Medic: lista programărilor, confirmare/refuz și notițe consultație | 4 (2+2) | Hațegan | — | — | Medicul vede programările viitoare, apasă „Confirmă” și la final trece diagnosticul. |
| **#24** | UI istoric programări cu recomandările medicului | 2 (M) | Isac | — | — | Închide bucla pacientului: vede consultația încheiată și citește recomandările. |
| **NOU-10** | Seed 3: programări istorice cu notițe și recomandări | 1 (S) | Măluțan | — | — | Pacientul de demo are deja un istoric bogat pe ecran încă de la primul cadru. |
| **#26** | Test de concurență (2 pacienți, același slot) & E2E | 3 (L) | Oara | — | — | Demonstrează robustețea tehnică: al doilea pacient primește eroare 409 Conflict. |
| **NOU-6** | Pregătire demo #1 (repetiții, regie, filmare, montaj) | 2 (M) | Matia | — | — | Asigură livrarea video la termen și fără gafe. |

**Total efort Sprint 3 planificat:** **32 puncte** (corespunde la ~2 zile pentru o echipă de 8 dezvoltatori + QA).

---

## 3. Ordinea de Tăiere (Cut List) în Caz de Întârziere

Dacă la jumătatea Z4 (după-amiaza zilei 4) echipa înregistrează întârzieri, se aplică **Protocolul de Reducere a Domeniului (Scope Reduction)** în următoarea ordine strictă:

```text
┌────────────────────────────────────────────────────────────────────────┐
│  1. Se taie NOU-10 (Seed 3 cu date istorice)                           │
│     ➔ Pacientul din demo va avea istoric gol la început (acceptabil)   │
├────────────────────────────────────────────────────────────────────────┤
│  2. Se taie #69 + #28a (Trimiterea emailului de confirmare)             │
│     ➔ Confirmarea se arată doar în interfața web (fără căsuța poștală) │
├────────────────────────────────────────────────────────────────────────┤
│  3. Se taie #32 + #30a (Notițele clinice detaliate în UI)              │
│     ➔ Consultația se oprește la apelul video finalizat cu succes       │
└────────────────────────────────────────────────────────────────────────┘
```

### 🔴 CE NU SE TAIE NICIODATĂ (Core Non-Negociabil):
* **Căutarea medicului** după specialitate / nume / oraș.
* **Afișarea calendarului și a intervalelor orare libere.**
* **Rezervarea programării fără suprapuneri** (integritatea bazei de date).
* **Confirmarea programării** de către medic în interfață.
* **Apelul video 1:1** în direct între pacient și medic.
