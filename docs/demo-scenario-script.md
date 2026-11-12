# Scenariu Demo #1: Script și Shot List (Max. 5 Minute) (#124)

**Proiect:** MedConnect  
**Sprint:** Sprint 2 (Pregătire livrabil Demo)  
**Responsabil:** Matia Opris (PM / Regizor Demo)  
**Durată maximă:** 5 minute (300 secunde)  
**Format video:** 1080p (1920x1080), 30 fps, format `.mp4` (codec H.264), audio AAC stereo clar.  

---

## 1. Personaje și Date de Test (Pre-încărcate din Seed)

Pentru a garanta un flux cursiv, folosim conturile create prin `seed.ts` și `seed-history.ts`:

* **Medicul:** Dr. Andrei Popescu
  * Email: `andrei.popescu@medconnect.ro` | Parolă: `Parola123!`
  * Specialitate: **Cardiologie** | Oraș: **București**
  * Servicii: Consultație Cabinet (250 RON, 45 min), Consultație Online Video (200 RON, 30 min)
  * Program de lucru: Luni–Vineri, 09:00 – 17:00
* **Pacientul 1 (Principal):** Maria Ionescu
  * Email: `maria.ionescu@gmail.com` | Parolă: `Parola123!`
* **Pacientul 2 (Test concurență):** Ion Georgescu
  * Email: `ion.georgescu@gmail.com` | Parolă: `Parola123!`

---

## 2. Scriptul Narativ Minut cu Minut

### **0:00 – 0:30 | Intro & Arhitectura Sistemului (30s)**
- **Ecran:** Pagina principală MedConnect (Landing Page), urmată de o scurtă prezentare a structurii monorepo (React SPA + NestJS API + PostgreSQL deployat pe Render cu HTTPS).
- **Narator (Voiceover):**  
  > *„Bună ziua! Vă prezentăm MedConnect, o platformă modernă de programări medicale și telemedicină dezvoltată în primele 3 sprinturi. Astăzi vom parcurge scenariul clinic complet: de la căutarea unui medic specialist și rezervarea fără riscul de suprapunere orară, până la confirmarea de către medic, consultația video live și emiterea notițelor medicale.”*

### **0:30 – 1:15 | Autentificare Pacient & Căutare Medic (45s)**
- **Ecran:** Pacientul Maria Ionescu este autentificată. Navighează pe pagina de căutare. Selectează specialitatea *Cardiologie* și orașul *București*.
- **Acțiune:** Se filtrează instantaneu lista; apare cardul doctorului Andrei Popescu cu badge-ul „Verificat”, calificative și tarife. Se dă click pe card pentru profilul complet.
- **Narator:**  
  > *„Maria are nevoie de o consultație cardiologică. Folosind filtrele rapide, găsește medicul potrivit în București. În pagina de profil, Maria poate consulta experiența medicului, clinica, recenziile și tipurile de consultație disponibile, alături de tarifele aferente.”*

### **1:15 – 2:00 | Selectare Slot și Rezervare Programare (45s)**
- **Ecran:** În pagina medicului, Maria deschide calendarul de disponibilitate. Intervale libere calculate automat din orarul săptămânal al doctorului.
- **Acțiune:** Alege data de mâine, intervalul **10:00 – 10:30 (Consultație Online)**. Trimite cererea de programare. Apare dialogul de succes cu statusul *În așteptare (PENDING)*.
- **Demonstrație Tehnică (Opțional / Scurt):** Prezentarea prevenirii suprapunerii orare garantată la nivel de bază de date prin PostgreSQL GiST exclusion constraint (niciun alt pacient nu poate rezerva același slot).
- **Narator:**  
  > *„Platforma calculează în timp real intervalele libere, excluzând programările deja existente. Maria selectează ora 10:00 pentru o consultație online. Tranzacția este salvată atomic în baza de date cu starea 'În așteptare'.”*

### **2:00 – 2:45 | Dashboard Medic & Confirmare (45s)**
- **Ecran:** Fereastră nouă de browser (incognito/al doilea profil): Dr. Andrei Popescu autentificat pe dashboard-ul de medic.
- **Acțiune:** Deschide tab-ul *Programări*. Vede cererea Mariei Ionescu pentru ora 10:00. Apasă butonul **„Confirmă Programarea”**.
- **Rezultat:** Statusul devine *CONFIRMAT*. Sistemul generează automat camera video privată și trimite emailul de confirmare prin serviciul SMTP.
- **Narator:**  
  > *„Trecem în rolul medicului. Dr. Popescu deschide agenda zilei, observă noua solicitare și o confirmă cu un singur click. În acel moment, backend-ul generează o cameră video privată unică pentru această programare și trimite confirmarea pe email.”*

### **2:45 – 3:45 | Videoconsultația Live 1:1 (60s)**
- **Ecran:** Split-screen (Maria în stânga, Dr. Popescu în dreapta).
- **Acțiune:** Ambii participanți apasă butonul **„Intră în Consultație”**. Se deschide interfața WebRTC Daily.co integrată direct în aplicație. Se observă conexiunea video și audio bidirecțională, controalele de microfon, cameră și încheiere apel.
- **Narator:**  
  > *„La ora stabilită, atât pacienta, cât și medicul intră în camera video securizată, accesibilă exclusiv participanților autorizați. Conexiunea WebRTC oferă calitate audio-video HD și latență redusă, permițând o interacțiune medicală fluidă direct din browser, fără softuri suplimentare.”*

### **3:45 – 4:30 | Notițe Clinice, Diagnostic și Recomandări (45s)**
- **Ecran:** Fereastra medicului după finalizarea apelului. Formularul de consultație.
- **Acțiune:** Dr. Popescu introduce:
  - *Diagnostic:* „Hipertensiune arterială stadiul 1, monitorizare de rutină”.
  - *Notițe clinice:* „Tensiune stabilă, fără simptome acute declarate”.
  - *Recomandări:* „Regim hiposodat, exercițiu fizic moderat zilnic 30 min, repetare profil lipidic peste 3 luni”.
  Apasă **„Salvează Notițele”**.
- **Narator:**  
  > *„După încheierea apelului, medicul înregistrează fișa consultației: diagnosticul, observațiile clinice și schema de recomandări terapeutice. Acestea sunt salvate securizat în baza de date.”*

### **4:30 – 5:00 | Istoricul Pacientului & Concluzii (30s)**
- **Ecran:** Maria Ionescu deschide secțiunea *Istoric Programări*.
- **Acțiune:** Consultația apare marcată ca *Finalizată*. Maria deschide detaliile și vede recomandările transmise de Dr. Popescu.
- **Narator:**  
  > *„Revenind la pacient, Maria găsește în istoricul său raportul complet al consultației, cu toate indicațiile medicului mereu la îndemână. Am demonstrat astfel fluxul clinic complet MedConnect din primele 3 sprinturi. Vă mulțumim!”*

---

## 3. Shot List Tabelar pentru Regie

| Cadru # | Interval Timp | Scenă / Fereastră | Utilizator / Rol | Acțiune pe ecran | Audio / Voce Narator | Elemente Grafice / Subtitrări |
| :---: | :---: | :--- | :--- | :--- | :--- | :--- |
| **1** | 0:00 – 0:15 | Landing Page & Header | Vizitator | Prezentare vizuală, comutare Dark/Light mode | Prezentare platformă MedConnect | Titlu: MedConnect MVP (Sprint 1–3) |
| **2** | 0:15 – 0:30 | Diagramă Arhitectură / Swagger | Admin / Dev | Prezentare scurtă NestJS API + PostgreSQL + Render | Arhitectura monorepo decuplată | Badge: HTTPS + Render Deploy |
| **3** | 0:30 – 0:50 | Pagina Căutare Medici | Pacient (Maria) | Selectare „Cardiologie”, „București” în formulare | Căutare medici specializați | Filtre reactive |
| **4** | 0:50 – 1:15 | Profil Medic Dr. Popescu | Pacient (Maria) | Click pe card medic, derulare bio, tarife | Vizualizare detalii medic | Badge „Medic Aprobat” |
| **5** | 1:15 – 1:40 | Calendar Rezervare | Pacient (Maria) | Selectare dată, alegere slot 10:00 (Online) | Calcul automat intervale libere | Slot orar: 10:00 – 10:30 |
| **6** | 1:40 – 2:00 | Confirmare Rezervare | Pacient (Maria) | Click „Rezervă Programare”, notificare succes | Prevenire suprapuneri (GiST) | Status: PENDING |
| **7** | 2:00 – 2:25 | Agenda Medicului | Medic (Dr. Popescu) | Autentificare, vizualizare cerere nouă în listă | Medicul verifică agenda | Notificare: Solicitare nouă |
| **8** | 2:25 – 2:45 | Acțiune Confirmare | Medic (Dr. Popescu) | Click buton „Confirmă Programare” | Generare cameră video + email | Status: CONFIRMAT |
| **9** | 2:45 – 3:45 | Apel Video WebRTC | Split Pacient / Medic | Ambii intră în apel, dialog video 1:1 live | Conexiune video HD privată Daily.co | WebRTC 1:1 Telemedicină |
| **10** | 3:45 – 4:25 | Formular Notițe Medic | Medic (Dr. Popescu) | Completare diagnostic & recomandări, salvare | Înregistrare raport medical | Diagnostic & Recomandări salvate |
| **11** | 4:25 – 4:50 | Istoric Consultații | Pacient (Maria) | Deschidere istoric, vizualizare recomandări | Pacientul accesează recomandările | Consultație Finalizată |
| **12** | 4:50 – 5:00 | Outro / GitHub Repo | Toți | Prezentare finală echipă, link repository | Mulțumiri și concluzii | MedConnect – Demo #1 Finalizat |
