# Definition of Done (DoD)

> Responsabil: Oara (QA) · Issue: #87 · **Propunere — de aprobat de echipă** la următorul daily / refinement.

Un task (issue) e **Done** doar când toate punctele care se aplică sunt bifate. Dacă un punct nu se aplică (ex. „teste UI” la un task de backend), se scrie „n/a” în PR.

## Pentru fiecare task

1. **Cod în PR** spre `main`, legat de issue (`Closes #<nr>` în descriere). Nimic direct pe `main`.
2. **Review** de la cel puțin un coleg, în maximum 24h de la deschiderea PR-ului. Comentariile sunt rezolvate.
3. **Teste scrise** pentru codul nou, conform [strategiei de testare](testing.md):
   - backend: unit, plus integrare/API pentru endpointuri noi (inclusiv 401/403 pe rutele protejate);
   - frontend: test de componentă pentru formulare și stări de eroare;
   - bug fix: un test care reproduce bug-ul.
4. **CI verde** (check-ul `CI status`: lint, type-check, teste, build, E2E).
5. **Checklistul de securitate** verificat pentru punctele relevante ([security-checklist.md](security-checklist.md)).
6. **Criteriile de acceptare** din issue sunt toate bifate.
7. **Testat pe mediul de test** (Render) după merge, de autor: fluxul funcționează cap-coadă.
8. **UI** (dacă e cazul): arată corect în mod luminos și întunecat, pe desktop și pe mobil; textele sunt în română; câmpurile au etichete.
9. **Documentație** actualizată, dacă se schimbă contractul API (`docs/openapi.yaml` / Swagger), variabilele de mediu (`.env.example`) sau pașii de pornire (README).
10. **Issue mutat în „Done”** pe tablă și închis.

## Pentru un sprint

- Toate taskurile din sprint sunt Done sau mutate explicit la refinement în sprintul următor.
- Fluxul de demo al sprintului merge pe mediul de test.
- Nu există bug-uri critice deschise pe fluxul de demo.
