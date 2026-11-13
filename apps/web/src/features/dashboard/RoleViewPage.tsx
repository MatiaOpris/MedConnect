import React from 'react'
import { Link } from 'react-router-dom'
import { ArrowLeft, Clock, ShieldCheck } from 'lucide-react'
import { Button } from '../../components/ui/button'
import { Card, CardContent } from '../../components/ui/card'
import { Badge } from '../../components/ui/badge'

interface RoleViewPageProps {
  title: string
  subtitle: string
  role: string
  actionLabel?: string
}

export const RoleViewPage: React.FC<RoleViewPageProps> = ({
  title,
  subtitle,
  role,
  actionLabel,
}) => {
  const roleLabelMap: Record<string, string> = {
    patient: 'Pacient',
    doctor: 'Medic',
    admin: 'Administrator',
  }

  return (
    <div className="space-y-6 py-4">
      <div className="flex flex-col sm:flex-row sm:items-center justify-between gap-4 pb-6 border-b border-border">
        <div>
          <div className="flex items-center gap-2 mb-1.5">
            <Badge variant="secondary" className="capitalize">
              Modul {roleLabelMap[role] || role}
            </Badge>
          </div>
          <h1 className="text-2xl sm:text-3xl font-bold tracking-tight text-foreground">{title}</h1>
          <p className="text-sm text-muted-foreground mt-1">{subtitle}</p>
        </div>

        <div className="flex items-center gap-3">
          <Link to="/dashboard">
            <Button variant="outline" size="sm">
              <ArrowLeft className="h-4 w-4 mr-1.5" /> Înapoi la Panou
            </Button>
          </Link>
          {actionLabel && (
            <Button size="sm">
              {actionLabel}
            </Button>
          )}
        </div>
      </div>

      <Card className="p-8 text-center space-y-4">
        <CardContent className="p-0 space-y-4">
          <div className="h-12 w-12 rounded-xl bg-primary/10 text-primary mx-auto flex items-center justify-center">
            <Clock className="h-6 w-6" />
          </div>
          <div className="max-w-md mx-auto space-y-1.5">
            <h3 className="text-base font-semibold text-foreground">Modulul {title}</h3>
            <p className="text-xs text-muted-foreground leading-relaxed">
              Această secțiune este integrată în fluxul de lucru MedConnect. Datele pot fi gestionate direct din panoul principal sau prin API-ul dedicat.
            </p>
          </div>
          <div className="pt-2 inline-flex items-center gap-2 text-xs text-primary bg-primary/10 px-3 py-1.5 rounded-full font-medium">
            <ShieldCheck className="h-4 w-4" /> Sesiune securizată MedConnect
          </div>
        </CardContent>
      </Card>
    </div>
  )
}
