import { http, HttpResponse } from 'msw';

export const handlers = [
  // Mock Specialties
  http.get('/api/specialties', () => {
    return HttpResponse.json([
      { id: 'spec-1', name: 'Cardiologie', description: 'Diagnostic cardiovascular' },
      { id: 'spec-2', name: 'Dermatologie', description: 'Boli de piele și alergii cutanate' },
      { id: 'spec-3', name: 'Neurologie', description: 'Afecțiuni ale sistemului nervos' },
      { id: 'spec-4', name: 'Pediatrie', description: 'Sănătate copii' },
    ]);
  }),

  // Mock Doctor Search
  http.get('/api/doctors/search', () => {
    return HttpResponse.json({
      data: [
        {
          id: 'doc-1',
          clinicName: 'CardioMed Center',
          city: 'București',
          experienceYears: 12,
          consultationFee: 250,
          user: { firstName: 'Andrei', lastName: 'Popescu', email: 'dr.popescu@medconnect.local' },
          specialties: [{ specialty: { id: 'spec-1', name: 'Cardiologie' } }],
          consultationTypes: [
            { type: 'IN_PERSON', durationMinutes: 30, price: 250 },
            { type: 'ONLINE', durationMinutes: 20, price: 180 },
          ],
        },
      ],
      meta: { total: 1, page: 1, limit: 10, totalPages: 1 },
    });
  }),

  // Mock Auth Me
  http.get('/api/auth/me', () => {
    return HttpResponse.json({
      user: {
        id: 'patient-1',
        email: 'pacient@medconnect.local',
        firstName: 'Ioan',
        lastName: 'Popa',
        role: 'PATIENT',
        gdprConsent: true,
      },
    });
  }),
];
