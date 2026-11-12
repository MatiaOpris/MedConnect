# Tablă, Ritualuri și Calendarul celor 5 Zile (#90)

**Proiect:** MedConnect  
**Sprint:** Sprint 1 (Fundație)  
**Responsabil:** Matia Opris (PM / Scrum Master)  

---

## 1. Structura Tablei GitHub Projects („Planuri Sprinturi”)

Gestionarea vizuală a taskurilor din repository-ul `MedConnect` este centralizată în GitHub Project-ul **„Planuri Sprinturi”**.

### Coloanele fluxului de lucru (Kanban / Scrum Board):
1. **Backlog:** Toate issue-urile identificate (S1–S7).
2. **Ready for Dev (Todo):** Taskurile prioritizate pentru sprintul curent, care respectă *Definition of Ready* (au specificații clare, criterii de acceptanță și persoană responsabilă alocată).
3. **In Progress:** Taskurile aflate în lucru activ (maximum 1 task / persoană simultan – *WIP Limit: 1*).
4. **In Review / PR:** Pull Request deschis în GitHub, cu teste și lint trecute în CI Actions, așteptând review de la minim un coleg.
5. **Testing / QA:** Funcționalitatea este integrată în `main` sau branch-ul de staging și este verificată funcțional de către Oara (QA).
6. **Done:** Îndeplinește în totalitate *Definition of Done* (cod compilat, teste unitare/integrare trecute, documentație actualizată, merge în `main`).

---

## 2. Ritualurile Echipei

| Ritual | Când & Cât | Participanți | Scop |
| :--- | :--- | :--- | :--- |
| **Daily Standup** | Zilnic, ora 09:30 (15 min) | Toată echipa | Sincronizare pe 3 întrebări: 1. Ce am livrat ieri? 2. Ce fac astăzi? 3. Ce blocaje am? |
| **Sprint Planning** | La începutul fiecărui sprint (1h) | Toată echipa | Estimare pe story points (S=1, M=2, L=3), angajament pe sprint goal, verificare dependențe. |
| **Backlog Refinement** | La mijlocul sprintului (30 min) | Matia, Tech Leads | Descompunerea taskurilor mari pentru sprintul următor (ex: împărțirea #30, #20, #22). |
| **Sprint Review & Demo** | La finalul fiecărui sprint (30 min) | Toată echipa | Demonstrarea funcționalităților reale pe mediul deployat / local. |
| **Retrospectivă** | La finalul sprintului (30 min) | Toată echipa | Analiza procesului: Ce a funcționat bine? Ce putem îmbunătăți? Plan de acțiuni concrete. |

---

## 3. Calendarul de 5 Zile pentru Primul Demo (Z1 – Z5)

Timpul total alocat primului demo este de **5 zile calendaristice**, grupând **Sprinturile 1, 2 și 3** (103 puncte din totalul de 200 al proiectului).

```text
  Z1 (Ziua 1)              Z2 (Ziua 2)              Z3 (Ziua 3)              Z4 (Ziua 4)              Z5 (Ziua 5)
┌────────────────────────┬────────────────────────┬────────────────────────┬────────────────────────┬────────────────────────┐
│  SPRINT 1 (Fundație)   │ S1 Finalizare ➔ S2     │  SPRINT 2 (Medici &    │  SPRINT 3 (Flux Clinic │  S3 Finalizare &       │
│                        │                        │  Agendă)               │  Complet)              │  PRODUCȚIE DEMO        │
│ • Monorepo & CI (#65,#66)• Deploy HTTPS (#67)    │ • Profil medic (#95,#96)• Creare programare(#19)│ • 09:00-12:00: Ultimele│
│ • DB Users & Roles(#61)│ • Seed 1 conturi(#122) │ • Agendă săptămână(#97)│ • Confirmare/refuz(#20)│   integrări în main    │
│ • CSS & Tailwind(#76,#77• Ecrane Auth (#72,#73)  │ • Durate consultații   │ • UI Programări (#22)  │ • 12:00: CODE FREEZE   │
│ • Docker local (#120)  │ • Mock OpenAPI (#121)  │   (#101) & Căutare(#99)│ • Video în programare  │ • 13:00: Dry Run 1     │
│ • Spike Video (#82,#84)├────────────────────────┤ • Interfață Daily video│   (#113,#25)           │ • 14:30: Dry Run 2     │
│ • Setup Teste (#86,#87)│  13:00 Kickoff S2      │   (#111,#112)          │ • Notițe & Recomandări │ • 15:30: Filmare video │
│                        │ • Început S2 backend   │ • Pagină profil (#104) │   (#30, #38)           │ • 16:30: Montaj & Audio│
│                        │                        │ • Seed 2 Medici (#123) │ • Test concurență (#26)│ • 18:00: UPLOAD .MP4   │
└────────────────────────┴────────────────────────┴────────────────────────┴────────────────────────┴────────────────────────┘
```

### Detalierea pe zile și ore:

### **Ziua 1 (Z1) – Fundație Tehnică și Setup**
- **09:30:** Kickoff & Workshop de Backlog (#89).
- **10:00 - 14:00:** Măluțan livrează structura monorepo (#65) și pornește CI (#66); Marchiș pornește migrația users (#61); Bene creează `docker-compose.yml` (#120).
- **14:00 - 18:00:** Isac și Hațegan pun bazele Tailwind și variabilelor CSS (#76, #77); Bochiș finalizează analiza comparativă Jitsi/Daily/Twilio (#82, #83); Oara definește DoD și setup-ul de teste (#86, #87).

### **Ziua 2 (Z2) – Autentificare, Deploy și Tranziția spre S2**
- **09:00 - 12:30:** Marchiș livrează endpoints de Register și Login (#62, #63); Măluțan adaugă guard-ul de roluri (#64); Tătar leagă ecranele de login/register (#72, #73); Măluțan configurează deploy-ul Render cu HTTPS (#67).
- **12:30 - 13:30:** *Sprint Review S1 & Tranziție spre Sprint 2*.
- **13:30 - 18:00:** Bene pornește CRUD profil medic (#95); Marchiș începe schema de agendă săptămânală (#97); Bochiș finalizează interfața VideoProvider (#111).

### **Ziua 3 (Z3) – Medici, Disponibilitate și Căutare (S2)**
- **09:00 - 13:00:** Marchiș termină agenda (#97); Măluțan adaugă tipurile de consultație (#101) și migrația de programări (#68); Tătar lucrează la căutarea medicilor (#102, #103); Isac dezvoltă pagina profilului de medic (#104).
- **13:00 - 17:00:** Bene calculează intervalele libere din agendă (#21); Bochiș livrează integrarea Daily (#112); Marchiș populează Seed 2 cu medici și orare reale (#123); Oara rulează testele de auth și roluri (#114, #115).
- **17:00 - 18:00:** *Refinement Sprint 3 (#117)* condus de Matia: stabilirea scenariului demo (#124) și a ordinii de tăiere.

### **Ziua 4 (Z4) – Fluxul Clinic Complet (S3)**
- **09:00 - 13:00:** Măluțan implementează crearea programării atomice fără suprapuneri (#19); Bene adaugă logica de confirmare/refuz (#20) și serviciul de email (#69, #28); Bochiș leagă camera video de programare (#113, #25).
- **13:00 - 18:00:** Tătar și Isac leagă UI-ul de calendar, rezervare și istoricul pacientului (#22, #24); Hațegan implementează ecranul medicului pentru confirmare și notițe consultație (#23, #32); Marchiș asigură API-ul notițelor și recomandărilor (#30).

### **Ziua 5 (Z5) – Înghețare, Verificare și Înregistrare Demo**
- **09:00 - 12:00:** Ultimele finisaje și bugfix-uri critice; Oara rulează testul de concurență (#26) și smoke testul E2E.
- **12:00 EXACT:** **CODE FREEZE.** Niciun commit sau PR nu mai intră în branch-ul `main`.
- **12:00 - 13:00:** Pregătire mediu: verificare deploy Render și rulare script de seed istoric (NOU-10).
- **13:00 - 14:00:** **Dry Run 1 (Prima repetiție completă)** parcursă cronometrat conform scenariului demo.
- **14:00 - 14:30:** Pauză tehnică și rezolvare anomalii regizorale.
- **14:30 - 15:30:** **Dry Run 2 (A doua repetiție)** – repetiție generală fără întreruperi.
- **15:30 - 16:30:** **Filmare Video Oficial** (OBS Studio, 1080p 30fps).
- **16:30 - 17:30:** Montaj, sincronizare audio, adăugare introducere și export `.mp4`.
- **17:30 - 18:00:** Upload fișier și predare livrabil.
