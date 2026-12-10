import { useState } from 'react';
import { useQuery, useQueryClient } from '@tanstack/react-query';
import { zodResolver } from '@hookform/resolvers/zod';
import { useForm } from 'react-hook-form';
import { z } from 'zod';
import {
  ConsultationType, consultationTypeInputSchema, profileNameSchema, profilePhoneSchema, updateDoctorProfileSchema,
} from '@medconnect/shared';
import { Button } from '@/components/ui/button';
import { Card, CardContent, CardHeader } from '@/components/ui/card';
import { CheckboxField } from '@/components/ui/checkbox-field';
import { Input } from '@/components/ui/text-input';
import { ErrorMessage } from '@/components/ui/error-message';
import { useAuth } from '../auth/context/AuthContext';
import { consultationLabels } from '../doctors/doctorProfileApi';
import { profileApi, type ContactProfile } from './profileApi';
import { doctorAccountApi, type OwnDoctorProfile } from './doctorAccountApi';

const consultationSchema = consultationTypeInputSchema.omit({ type: true });
const doctorFormSchema = updateDoctorProfileSchema.innerType().required().extend({
  firstName: profileNameSchema,
  lastName: profileNameSchema,
  phoneNumber: profilePhoneSchema,
  specialtyIds: z.array(z.string()).min(1, 'Selectează cel puțin o specialitate.'),
  consultations: z.object({
    ONLINE: consultationSchema.nullable(),
    IN_PERSON: consultationSchema.nullable(),
  }),
});
type DoctorFields = z.infer<typeof doctorFormSchema>;
interface DoctorProfileData {
  contact: ContactProfile;
  professional: OwnDoctorProfile;
}

function formValues({ contact, professional }: DoctorProfileData): DoctorFields {
  const consultations: DoctorFields['consultations'] = { ONLINE: null, IN_PERSON: null };
  for (const consultation of professional.consultationTypes) {
    consultations[consultation.type] = { durationMinutes: consultation.durationMinutes, price: Number(consultation.price) };
  }
  return {
    firstName: contact.firstName, lastName: contact.lastName, phoneNumber: contact.phoneNumber ?? '',
    clinicName: professional.clinicName, city: professional.city, experienceYears: professional.experienceYears,
    bio: professional.bio ?? '', specialtyIds: professional.specialties.map(({ specialty }) => specialty.id), consultations,
  };
}

function DoctorForm({ profile, token, onSaved }: {
  profile: DoctorProfileData;
  token: string | null;
  onSaved: (profile: DoctorProfileData) => void;
}) {
  const [feedback, setFeedback] = useState<{ success: boolean; message: string } | null>(null);
  const queryClient = useQueryClient();
  const { register, handleSubmit, reset, watch, setValue, formState: { errors, isSubmitting } } = useForm<DoctorFields>({
    resolver: zodResolver(doctorFormSchema),
    defaultValues: formValues(profile),
  });
  const consultations = watch('consultations');
  const catalog = useQuery({ queryKey: ['specialties'], queryFn: doctorAccountApi.specialties, retry: false });
  const specialties = [
    ...(catalog.data ?? []),
    ...profile.professional.specialties.map(({ specialty }) => specialty)
      .filter(({ id }) => !catalog.data?.some((specialty) => specialty.id === id)),
  ];

  async function save(data: DoctorFields) {
    setFeedback(null);
    const savedSections = new Set<string>();
    let section = 'profil';
    try {
      // Re-read on every attempt, including when a previous response was lost after a successful write.
      const [contact, professional] = await Promise.all([profileApi.get(token), doctorAccountApi.get(token)]);
      const current: DoctorProfileData = { contact, professional };
      section = 'datele de contact';
      const phoneNumber = data.phoneNumber || null;
      if (contact.firstName !== data.firstName || contact.lastName !== data.lastName || contact.phoneNumber !== phoneNumber) {
        current.contact = await profileApi.update({ firstName: data.firstName, lastName: data.lastName, phoneNumber }, token);
        savedSections.add(section);
      }

      section = 'datele profesionale';
      const bio = data.bio || null;
      if (professional.clinicName !== data.clinicName || professional.city !== data.city
        || professional.experienceYears !== data.experienceYears || professional.bio !== bio) {
        current.professional = await doctorAccountApi.update({
          clinicName: data.clinicName, city: data.city, experienceYears: data.experienceYears, bio,
        }, token);
        savedSections.add(section);
      }

      section = 'specialitățile';
      // Add replacements first, since the API requires keeping at least one specialty.
      for (const id of data.specialtyIds) {
        if (!current.professional.specialties.some(({ specialty }) => specialty.id === id)) {
          const saved = await doctorAccountApi.changeSpecialty('add', id, token);
          current.professional.specialties = saved.map((specialty) => ({ specialty }));
          savedSections.add(section);
        }
      }
      for (const { specialty } of [...current.professional.specialties]) {
        if (!data.specialtyIds.includes(specialty.id)) {
          const saved = await doctorAccountApi.changeSpecialty('remove', specialty.id, token);
          current.professional.specialties = saved.map((specialty) => ({ specialty }));
          savedSections.add(section);
        }
      }

      for (const type of [ConsultationType.ONLINE, ConsultationType.IN_PERSON]) {
        const values = data.consultations[type];
        if (!values) continue;
        const existing = current.professional.consultationTypes.find((consultation) => consultation.type === type);
        if (existing && existing.durationMinutes === values.durationMinutes && Number(existing.price) === values.price) continue;
        section = `consultația ${consultationLabels[type].toLowerCase()}`;
        const saved = await doctorAccountApi.saveConsultation({ ...values, type }, existing?.id, token);
        current.professional.consultationTypes = [
          ...current.professional.consultationTypes.filter((consultation) => consultation.type !== type), saved,
        ];
        savedSections.add(section);
      }

      current.professional.user = {
        ...current.professional.user,
        firstName: current.contact.firstName,
        lastName: current.contact.lastName,
        phoneNumber: current.contact.phoneNumber,
      };
      onSaved(current);
      reset(formValues(current));
      setFeedback({ success: true, message: 'Toate modificările profilului au fost salvate.' });
    } catch (error) {
      const message = error instanceof Error ? error.message : 'Verifică conexiunea și încearcă din nou.';
      const partial = savedSections.size > 0
        ? `Salvare parțială. Au fost salvate ${[...savedSections].join(', ')}. `
        : '';
      setFeedback({
        success: false,
        message: `${partial}Nu s-a finalizat salvarea pentru ${section}. ${message} Editările sunt păstrate în formular. Poți reîncerca salvarea.`,
      });
    } finally {
      void queryClient.invalidateQueries({ queryKey: ['doctors-search'] });
      void queryClient.invalidateQueries({ queryKey: ['doctor-profile', profile.professional.id] });
    }
  }

  return (
    <form aria-label="Profil profesional medic" noValidate onSubmit={handleSubmit(save)} onChange={() => setFeedback(null)} className="space-y-6">
      <fieldset disabled={isSubmitting} className="min-w-0 space-y-6">
        <legend className="sr-only">Datele profilului</legend>
        <section aria-label="Date de contact" className="space-y-4">
          <h2 className="font-semibold">Date de contact</h2>
          <div className="space-y-1.5">
            <label htmlFor="doctor-email" className="text-sm font-medium">Adresă email</label>
            <Input id="doctor-email" type="email" value={profile.contact.email} readOnly />
          </div>
          <div className="grid gap-4 sm:grid-cols-2">
            {([
              { name: 'firstName', label: 'Prenume', autoComplete: 'given-name' },
              { name: 'lastName', label: 'Nume', autoComplete: 'family-name' },
            ] as const).map(({ name, label, autoComplete }) => (
              <div key={name} className="space-y-1.5">
                <label htmlFor={`doctor-${name}`} className="text-sm font-medium">{label}</label>
                <Input id={`doctor-${name}`} required autoComplete={autoComplete} aria-invalid={!!errors[name]}
                  aria-describedby={errors[name] ? `doctor-${name}-error` : undefined} {...register(name)} />
                <ErrorMessage id={`doctor-${name}-error`}>{errors[name]?.message}</ErrorMessage>
              </div>
            ))}
          </div>
          <div className="space-y-1.5">
            <label htmlFor="doctor-phone" className="text-sm font-medium">Telefon</label>
            <Input id="doctor-phone" type="tel" autoComplete="tel" aria-invalid={!!errors.phoneNumber}
              aria-describedby={errors.phoneNumber ? 'doctor-phone-error' : undefined} {...register('phoneNumber')} />
            <ErrorMessage id="doctor-phone-error">{errors.phoneNumber?.message}</ErrorMessage>
          </div>
        </section>

        <section aria-label="Date profesionale" className="space-y-4 border-t pt-6">
          <h2 className="font-semibold">Date profesionale</h2>
          <div className="grid gap-4 sm:grid-cols-2">
            {([
              { name: 'clinicName', label: 'Clinică / cabinet', autoComplete: 'organization' },
              { name: 'city', label: 'Oraș', autoComplete: 'address-level2' },
            ] as const).map(({ name, label, autoComplete }) => (
              <div key={name} className="space-y-1.5">
                <label htmlFor={`doctor-${name}`} className="text-sm font-medium">{label}</label>
                <Input id={`doctor-${name}`} required autoComplete={autoComplete} aria-invalid={!!errors[name]}
                  aria-describedby={errors[name] ? `doctor-${name}-error` : undefined} {...register(name)} />
                <ErrorMessage id={`doctor-${name}-error`}>{errors[name]?.message}</ErrorMessage>
              </div>
            ))}
          </div>
          <div className="space-y-1.5">
            <label htmlFor="doctor-experienceYears" className="text-sm font-medium">Ani de experiență</label>
            <Input id="doctor-experienceYears" required type="number" min="0" max="60" step="1" aria-invalid={!!errors.experienceYears}
              aria-describedby={errors.experienceYears ? 'doctor-experience-error' : undefined}
              {...register('experienceYears', { valueAsNumber: true })} />
            <ErrorMessage id="doctor-experience-error">{errors.experienceYears?.message}</ErrorMessage>
          </div>
          <div className="space-y-1.5">
            <label htmlFor="doctor-bio" className="text-sm font-medium">Despre medic</label>
            <textarea id="doctor-bio" rows={4} maxLength={2000}
              className="w-full rounded-md border border-input bg-card p-3 text-base focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-ring disabled:opacity-50 sm:text-sm"
              aria-invalid={!!errors.bio} aria-describedby={errors.bio ? 'doctor-bio-error' : undefined} {...register('bio')} />
            <ErrorMessage id="doctor-bio-error">{errors.bio?.message}</ErrorMessage>
          </div>
        </section>

        <fieldset aria-describedby="doctor-specialties-error" className="space-y-3 border-t pt-6">
          <legend className="font-semibold">Specialități</legend>
          {catalog.isPending && <p role="status">Se încarcă specialitățile…</p>}
          {catalog.isError && <div className="space-y-2">
            <ErrorMessage>Lista specialităților nu a putut fi încărcată.</ErrorMessage>
            <Button type="button" variant="outline" disabled={catalog.isFetching} onClick={() => void catalog.refetch()}>Reîncarcă specialitățile</Button>
          </div>}
          {specialties.map(({ id, name }) => (
            <CheckboxField key={id} id={`doctor-specialty-${id}`} label={name} value={id}
              aria-invalid={!!errors.specialtyIds} aria-describedby={errors.specialtyIds ? 'doctor-specialties-error' : undefined}
              {...register('specialtyIds')} />
          ))}
          <ErrorMessage id="doctor-specialties-error">{errors.specialtyIds?.message}</ErrorMessage>
        </fieldset>

        <section aria-label="Tarife consultații" className="space-y-4 border-t pt-6">
          <h2 className="font-semibold">Tarife consultații</h2>
          <div className="grid gap-4 sm:grid-cols-2">
            {[ConsultationType.ONLINE, ConsultationType.IN_PERSON].map((type) => {
              const label = consultationLabels[type];
              return (
                <div key={type} className="min-w-0 space-y-4 rounded-lg border p-4">
                  <h3 className="font-semibold">{label}</h3>
                  {consultations[type] ? <>
                    <div className="space-y-1.5">
                      <label htmlFor={`consultation-${type}-price`} className="text-sm font-medium">Tarif {label.toLowerCase()} (lei)</label>
                      <Input id={`consultation-${type}-price`} type="number" min="0" max="100000" step="0.01" required
                        aria-invalid={!!errors.consultations?.[type]?.price}
                        aria-describedby={errors.consultations?.[type]?.price ? `consultation-${type}-price-error` : undefined}
                        {...register(`consultations.${type}.price`, { valueAsNumber: true })} />
                      <ErrorMessage id={`consultation-${type}-price-error`}>{errors.consultations?.[type]?.price?.message}</ErrorMessage>
                    </div>
                    <div className="space-y-1.5">
                      <label htmlFor={`consultation-${type}-duration`} className="text-sm font-medium">Durată {label.toLowerCase()} (minute)</label>
                      <Input id={`consultation-${type}-duration`} type="number" min="5" max="240" step="1" required
                        aria-invalid={!!errors.consultations?.[type]?.durationMinutes}
                        aria-describedby={errors.consultations?.[type]?.durationMinutes ? `consultation-${type}-duration-error` : undefined}
                        {...register(`consultations.${type}.durationMinutes`, { valueAsNumber: true })} />
                      <ErrorMessage id={`consultation-${type}-duration-error`}>{errors.consultations?.[type]?.durationMinutes?.message}</ErrorMessage>
                    </div>
                    {!profile.professional.consultationTypes.some((consultation) => consultation.type === type) && (
                      <Button type="button" variant="ghost" onClick={() => {
                        setValue(`consultations.${type}`, null, { shouldDirty: true, shouldValidate: true });
                        setFeedback(null);
                      }}>Anulează configurarea</Button>
                    )}
                  </> : <Button type="button" variant="outline" className="w-full whitespace-normal"
                    onClick={() => {
                      setValue(`consultations.${type}`, { price: Number.NaN, durationMinutes: Number.NaN }, { shouldDirty: true });
                      setFeedback(null);
                    }}>
                    Configurează consultația {label.toLowerCase()}
                  </Button>}
                </div>
              );
            })}
          </div>
        </section>
      </fieldset>
      <div className="space-y-3 border-t pt-6">
        <Button type="submit" isLoading={isSubmitting}>Salvează modificările</Button>
        {feedback?.success && <p role="status" className="text-sm text-primary">{feedback.message}</p>}
        {feedback && !feedback.success && <ErrorMessage>{feedback.message}</ErrorMessage>}
      </div>
    </form>
  );
}

export function DoctorProfileEditor() {
  const { user, token, login } = useAuth();
  const queryClient = useQueryClient();
  const queryKey = ['doctor-full-profile', user?.id];
  const profile = useQuery({
    queryKey,
    queryFn: async (): Promise<DoctorProfileData> => {
      const [contact, professional] = await Promise.all([profileApi.get(token), doctorAccountApi.get(token)]);
      return { contact, professional };
    },
    enabled: user?.role === 'doctor',
    gcTime: 0, staleTime: 0, retry: false, refetchOnWindowFocus: false,
  });

  return (
    <Card className="mx-auto my-10 max-w-3xl">
      <CardHeader><h1 className="text-2xl font-semibold">Profil profesional medic</h1></CardHeader>
      <CardContent>
        {profile.isPending ? <p role="status">Se încarcă profilul profesional…</p>
          : profile.isError ? <div className="space-y-3">
            <ErrorMessage>Profilul profesional nu a putut fi încărcat.</ErrorMessage>
            <Button variant="outline" disabled={profile.isFetching} onClick={() => void profile.refetch()}>Reîncarcă profilul profesional</Button>
          </div>
            : <DoctorForm profile={profile.data} token={token} onSaved={(saved) => {
              queryClient.setQueryData(queryKey, saved);
              queryClient.setQueryData(['contact-profile', user?.id], saved.contact);
              if (user) login({ user: { ...user, name: `${saved.contact.firstName} ${saved.contact.lastName}` }, token: token ?? undefined });
            }} />}
      </CardContent>
    </Card>
  );
}
