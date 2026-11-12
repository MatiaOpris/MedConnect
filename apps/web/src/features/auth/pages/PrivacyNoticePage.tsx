import { Card, CardContent, CardHeader } from '@/components/ui/card';

export function PrivacyNoticePage() {
  return (
    <Card className="mx-auto my-10 max-w-2xl">
      <CardHeader><h1 className="text-2xl font-semibold">Privacy notice</h1></CardHeader>
      <CardContent className="space-y-4 text-sm leading-relaxed text-muted-foreground">
        <p>When you register, MedConnect uses your name, email address, and password to create your account and let you sign in. The app records your consent with your account.</p>
        <p>You can add a phone number and update your contact details in My profile. These details are used to manage your account and contact information.</p>
      </CardContent>
    </Card>
  );
}
