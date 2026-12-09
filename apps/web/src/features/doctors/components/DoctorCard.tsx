import React from 'react';
import { Link, useNavigate } from 'react-router-dom';
import { MapPin, Briefcase, ChevronRight, Stethoscope } from 'lucide-react';
import { Card, CardContent } from '@/components/ui/card';
import { Badge } from '@/components/ui/badge';
import { Button } from '@/components/ui/button';
import { cn } from '@/lib/utils';
import { consultationLabels, type DoctorProfileDetails } from '../doctorProfileApi';

export interface DoctorCardProps {
  doctor: DoctorProfileDetails;
  className?: string;
}

export function DoctorCard({ doctor, className }: DoctorCardProps) {
  const navigate = useNavigate();
  const { id, user, clinicName, city, specialties, experienceYears, consultationTypes, consultationFee } = doctor;
  const fullName = `Dr. ${user.firstName} ${user.lastName}`;
  const profileUrl = `/doctors/${id}`;

  // Calculate minimum price from consultation types or fallback consultation fee
  const minPrice = consultationTypes?.length
    ? Math.min(...consultationTypes.map((c) => Number(c.price)))
    : consultationFee != null
    ? Number(consultationFee)
    : null;

  const initials = `${user.firstName?.[0] || ''}${user.lastName?.[0] || ''}`.toUpperCase() || 'DR';

  const handleCardClick = (e: React.MouseEvent) => {
    // If the click is already on an anchor or button, let default behavior take over
    const target = e.target as HTMLElement;
    if (target.closest('a') || target.closest('button')) return;
    navigate(profileUrl);
  };

  return (
    <Card
      role="article"
      aria-label={`Card medic ${fullName}`}
      onClick={handleCardClick}
      className={cn(
        'group cursor-pointer transition-all duration-200 hover:border-primary/50 hover:shadow-md focus-within:ring-2 focus-within:ring-primary',
        className,
      )}
    >
      <CardContent className="p-5 sm:p-6">
        <div className="flex flex-col sm:flex-row items-start sm:items-center gap-4 sm:gap-5">
          {/* Avatar / Photo */}
          <div className="relative shrink-0">
            <div
              className="flex h-16 w-16 sm:h-20 sm:w-20 items-center justify-center rounded-full bg-primary/10 text-primary border-2 border-primary/20 text-xl font-bold tracking-wider group-hover:scale-105 transition-transform"
              aria-hidden="true"
            >
              {initials}
            </div>
            <div className="absolute -bottom-1 -right-1 rounded-full bg-background p-1 shadow-sm border">
              <Stethoscope className="h-3.5 w-3.5 text-primary" aria-hidden="true" />
            </div>
          </div>

          {/* Details */}
          <div className="flex-1 min-w-0 space-y-2">
            <div className="flex flex-wrap items-baseline justify-between gap-2">
              <Link
                to={profileUrl}
                className="text-lg sm:text-xl font-bold tracking-tight text-foreground hover:text-primary transition-colors focus:outline-none focus:underline"
              >
                {fullName}
              </Link>

              {minPrice !== null && (
                <span className="text-sm font-semibold text-primary">
                  De la {minPrice} lei
                </span>
              )}
            </div>

            {/* Specialties */}
            {specialties?.length > 0 && (
              <div className="flex flex-wrap gap-1.5" aria-label="Specialități">
                {specialties.map(({ specialty }) => (
                  <Badge key={specialty.id} variant="secondary" className="text-xs font-medium">
                    {specialty.name}
                  </Badge>
                ))}
              </div>
            )}

            {/* Consultation types & durations (ordine fixă: Online, apoi La cabinet) */}
            {consultationTypes?.length > 0 && (
              <ul className="flex flex-wrap gap-1.5" aria-label="Tipuri de consultație">
                {(['ONLINE', 'IN_PERSON'] as const).flatMap((type) =>
                  consultationTypes
                    .filter((c) => c.type === type)
                    .map((c) => (
                      <li key={type}>
                        <Badge variant="outline" className="text-xs font-medium">
                          {consultationLabels[type]} · {c.durationMinutes} min
                        </Badge>
                      </li>
                    )),
                )}
              </ul>
            )}

            {/* Clinic & City & Experience */}
            <div className="flex flex-wrap items-center gap-x-4 gap-y-1 text-sm text-muted-foreground pt-1">
              <span className="inline-flex items-center gap-1">
                <MapPin className="h-3.5 w-3.5 text-muted-foreground shrink-0" aria-hidden="true" />
                <span>{[clinicName, city].filter(Boolean).join(', ')}</span>
              </span>

              {experienceYears > 0 && (
                <span className="inline-flex items-center gap-1">
                  <Briefcase className="h-3.5 w-3.5 text-muted-foreground shrink-0" aria-hidden="true" />
                  <span>{experienceYears} {experienceYears === 1 ? 'an' : 'ani'} experiență</span>
                </span>
              )}
            </div>
          </div>

          {/* Action button */}
          <div className="sm:self-center shrink-0 w-full sm:w-auto pt-2 sm:pt-0">
            <Link to={profileUrl} className="w-full sm:w-auto block">
              <Button
                variant="outline"
                size="sm"
                className="w-full sm:w-auto gap-1 text-foreground group-hover:bg-primary group-hover:text-primary-foreground transition-colors"
              >
                <span>Vezi profil</span>
                <ChevronRight className="h-4 w-4" aria-hidden="true" />
              </Button>
            </Link>
          </div>
        </div>
      </CardContent>
    </Card>
  );
}
