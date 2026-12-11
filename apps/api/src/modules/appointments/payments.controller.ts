import { BadRequestException, Body, Controller, Headers, Param, Patch, Post, Req, UseGuards } from '@nestjs/common';
import { ApiOperation, ApiTags } from '@nestjs/swagger';
import { Request } from 'express';
import { JwtAuthGuard } from '../../common/guards/jwt-auth.guard';
import { RolesGuard } from '../../common/guards/roles.guard';
import { Roles } from '../../common/decorators/roles.decorator';
import { CurrentUser } from '../../common/decorators/current-user.decorator';
import { UserRole, paymentMethodUpdateSchema } from '@medconnect/shared';
import { parseBody } from '../../common/validation/parse-body';
import { PaymentsService } from './payments.service';

@ApiTags('Test payments')
@Controller()
export class PaymentsController {
  constructor(private readonly payments: PaymentsService) {}

  @Post('payments/setup-intent')
  @UseGuards(JwtAuthGuard, RolesGuard)
  @Roles(UserRole.PATIENT)
  @ApiOperation({ summary: 'Create a Stripe test SetupIntent for an online appointment' })
  setup(@CurrentUser('id') patientId: string) { return this.payments.createSetupIntent(patientId); }

  @Post('appointments/:id/payment-retry')
  @UseGuards(JwtAuthGuard, RolesGuard)
  @Roles(UserRole.PATIENT)
  retry(@CurrentUser('id') patientId: string, @Param('id') id: string) { return this.payments.retry(patientId, id); }

  @Post('appointments/:id/payment-method')
  @UseGuards(JwtAuthGuard, RolesGuard)
  @Roles(UserRole.PATIENT)
  replaceMethod(@CurrentUser('id') patientId: string, @Param('id') id: string, @Body() body: unknown) {
    const parsed = parseBody(paymentMethodUpdateSchema, body);
    return this.payments.replacePaymentMethod(patientId, id, parsed.setupIntentId);
  }

  @Patch('appointments/:id/clinic-paid')
  @UseGuards(JwtAuthGuard, RolesGuard)
  @Roles(UserRole.DOCTOR)
  markClinicPaid(@CurrentUser('id') doctorId: string, @Param('id') id: string) { return this.payments.markClinicPaid(doctorId, id); }

  @Post('payments/stripe-webhook')
  @ApiOperation({ summary: 'Stripe signed webhook endpoint' })
  webhook(@Req() req: Request & { rawBody?: Buffer }, @Headers('stripe-signature') signature?: string) {
    if (!req.rawBody || !signature) throw new BadRequestException('Invalid Stripe signature.');
    return this.payments.handleWebhook(req.rawBody, signature);
  }
}
