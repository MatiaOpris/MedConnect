import { useState } from 'react';
import { Link } from 'react-router-dom';
import { useQuery } from '@tanstack/react-query';
import { zodResolver } from '@hookform/resolvers/zod';
import { useForm } from 'react-hook-form';
import { z } from 'zod';
import { profileNameSchema, profilePhoneSchema } from '@medconnect/shared';
import { Button } from '@/components/ui/button';
import { Card, CardContent, CardHeader } from '@/components/ui/card';
import { ErrorMessage } from '@/components/ui/error-message';
import { Input } from '@/components/ui/text-input';
import { useAuth } from '../auth/context/AuthContext';
import { profileApi, type ContactProfile } from './profileApi';
import { AccountDataActions } from './AccountDataActions';
import { DoctorProfileEditor } from './DoctorProfileEditor';

const profileFormSchema = z.object({ firstName: profileNameSchema, lastName: profileNameSchema, phoneNumber: profilePhoneSchema });
type ProfileFields = z.infer<typeof profileFormSchema>;

const fields = [
  { name: 'firstName', label: 'First name', autoComplete: 'given-name', type: 'text', required: true },
  { name: 'lastName', label: 'Last name', autoComplete: 'family-name', type: 'text', required: true },
  { name: 'phoneNumber', label: 'Phone number', autoComplete: 'tel', type: 'tel', required: false },
] as const;

function profileFields(profile: ContactProfile): ProfileFields {
  const { firstName, lastName, phoneNumber } = profile;
  return { firstName, lastName, phoneNumber: phoneNumber ?? '' };
}

function ProfileForm({ profile, token }: { profile: ContactProfile; token: string | null }) {
  const [feedback, setFeedback] = useState<{ type: 'success' | 'error'; message: string } | null>(null);
  const { register, handleSubmit, reset, formState: { errors, isSubmitting } } = useForm<ProfileFields>({
    resolver: zodResolver(profileFormSchema),
    defaultValues: profileFields(profile),
  });

  async function save(data: ProfileFields) {
    setFeedback(null);
    try {
      const saved = await profileApi.update({ ...data, phoneNumber: data.phoneNumber || null }, token);
      reset(profileFields(saved));
      setFeedback({ type: 'success', message: 'Profile saved successfully.' });
    } catch (error) {
      setFeedback({ type: 'error', message: error instanceof Error ? error.message : 'Could not save your profile. Please try again.' });
    }
  }

  return (
    <form noValidate onSubmit={handleSubmit(save)} onChange={() => setFeedback(null)} className="space-y-4">
      <fieldset disabled={isSubmitting} className="space-y-4">
        <legend className="sr-only">Contact details</legend>
        <div className="space-y-1.5">
          <label htmlFor="profile-email" className="text-sm font-medium">Email address</label>
          <Input id="profile-email" type="email" value={profile.email} readOnly />
        </div>
        {fields.map(({ name, label, autoComplete, type, required }) => {
          const id = `profile-${name}`;
          const error = errors[name]?.message;
          return (
            <div key={name} className="space-y-1.5">
              <label htmlFor={id} className="text-sm font-medium">{label}</label>
              <Input id={id} type={type} autoComplete={autoComplete} required={required}
                aria-invalid={!!error} aria-describedby={error ? `${id}-error` : undefined} {...register(name)} />
              <ErrorMessage id={`${id}-error`}>{error}</ErrorMessage>
            </div>
          );
        })}
      </fieldset>
      <Button type="submit" isLoading={isSubmitting}>{isSubmitting ? 'Saving…' : 'Save changes'}</Button>
      {feedback?.type === 'success' && <p role="status" className="text-sm text-primary">{feedback.message}</p>}
      {feedback?.type === 'error' && <ErrorMessage>{feedback.message}</ErrorMessage>}
    </form>
  );
}

export function ProfilePage() {
  const { user, token } = useAuth();
  const profile = useQuery({
    queryKey: ['contact-profile', user?.id],
    queryFn: () => profileApi.get(token),
    enabled: !!user && user.role !== 'doctor',
    gcTime: 0,
    staleTime: 0,
    refetchOnWindowFocus: false,
    retry: false,
  });

  if (user?.role === 'doctor') {
    return <><DoctorProfileEditor key={user.id} /><AccountDataActions /></>;
  }

  return (
    <>
    <Card className="mx-auto my-10 max-w-lg">
      <CardHeader><h1 className="text-2xl font-semibold">My profile</h1></CardHeader>
      <CardContent>
        {!user && <p>Please <Link to="/login" className="text-primary underline">sign in</Link> to view your profile.</p>}
        {user && profile.isPending && <p role="status">Loading your profile…</p>}
        {user && profile.isError && (
          <div className="space-y-3">
            <ErrorMessage>Could not load your profile. If your session has expired, sign in again.</ErrorMessage>
            <Button variant="outline" disabled={profile.isFetching} onClick={() => void profile.refetch()}>Try again</Button>
          </div>
        )}
        {user && profile.isSuccess && <ProfileForm key={profile.data.id} profile={profile.data} token={token} />}
      </CardContent>
    </Card>
    {user && profile.isSuccess && (
      <div className="mx-auto flex max-w-lg flex-col gap-2">
        {user.role === 'patient' && (
          <Button asChild variant="outline"><Link to="/records">Dosarul meu medical</Link></Button>
        )}
      </div>
    )}
    {user && profile.isSuccess && <AccountDataActions />}
    </>
  );
}
