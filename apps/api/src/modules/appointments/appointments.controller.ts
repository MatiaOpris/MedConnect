import {
  Controller,
  Get,
  Post,
  Patch,
  Delete,
  HttpCode,
  Body,
  Param,
  UseGuards,
} from '@nestjs/common';
import { ApiTags, ApiOperation } from '@nestjs/swagger';
import { AppointmentsService } from './appointments.service';
import { JwtAuthGuard } from '../../common/guards/jwt-auth.guard';
import { RolesGuard } from '../../common/guards/roles.guard';
import { Roles } from '../../common/decorators/roles.decorator';
import { CurrentUser } from '../../common/decorators/current-user.decorator';
import {
  UserRole,
  CreateAppointmentInput,
  createAppointmentSchema,
  consultationNoteSchema,
  cancelAppointmentSchema,
  rescheduleAppointmentSchema,
} from '@medconnect/shared';
import { parseBody } from '../../common/validation/parse-body';

@ApiTags('Programări')
@Controller('appointments')
@UseGuards(JwtAuthGuard, RolesGuard)
export class AppointmentsController {
  constructor(private readonly appointmentsService: AppointmentsService) {}

  @Post()
  @Roles(UserRole.PATIENT)
  @ApiOperation({ summary: 'Creare programare nouă (Pacient)' })
  async create(
    @CurrentUser('id') patientId: string,
    @Body() body: CreateAppointmentInput,
  ) {
    const validated = createAppointmentSchema.parse(body);
    return this.appointmentsService.createAppointment(patientId, validated);
  }

  @Get('my-patient')
  @Roles(UserRole.PATIENT)
  @ApiOperation({ summary: 'Istoric programări pacient (viitoare și trecute)' })
  async getPatientAppointments(@CurrentUser('id') patientId: string) {
    return this.appointmentsService.getPatientAppointments(patientId);
  }

  @Get('my-doctor')
  @Roles(UserRole.DOCTOR)
  @ApiOperation({ summary: 'Agenda programărilor medicului conectat' })
  async getDoctorAppointments(@CurrentUser('id') doctorUserId: string) {
    return this.appointmentsService.getDoctorAppointments(doctorUserId);
  }

  @Post(':id/video-token')
  @Roles(UserRole.PATIENT, UserRole.DOCTOR)
  @ApiOperation({ summary: 'Intrare în videoconsultația proprie în intervalul programării' })
  async joinVideo(@Param('id') id: string, @CurrentUser('id') userId: string) {
    return this.appointmentsService.joinVideoAppointment(id, userId);
  }

  @Patch(':id/cancel')
  @Roles(UserRole.PATIENT)
  @ApiOperation({ summary: 'Cancel an own appointment (patient)' })
  async cancel(@Param('id') id: string, @CurrentUser('id') patientId: string, @Body() body: unknown) {
    const { reason } = parseBody(cancelAppointmentSchema, body ?? {});
    return this.appointmentsService.cancelAppointment(id, patientId, reason);
  }

  @Patch(':id/doctor-cancel')
  @Roles(UserRole.DOCTOR)
  @ApiOperation({ summary: 'Cancel an appointment as its doctor' })
  async doctorCancel(@Param('id') id: string, @CurrentUser('id') doctorId: string, @Body() body: unknown) {
    const { reason } = parseBody(cancelAppointmentSchema, body ?? {});
    return this.appointmentsService.cancelAppointmentByDoctor(id, doctorId, reason);
  }

  @Patch(':id/reschedule')
  @Roles(UserRole.PATIENT)
  @ApiOperation({ summary: 'Move an own appointment to another time (patient)' })
  async reschedule(@Param('id') id: string, @CurrentUser('id') patientId: string, @Body() body: unknown) {
    const { startTime } = parseBody(rescheduleAppointmentSchema, body);
    return this.appointmentsService.rescheduleAppointment(id, patientId, startTime);
  }

  @Patch(':id/confirm')
  @Roles(UserRole.DOCTOR)
  @ApiOperation({ summary: 'Confirmare programare de către medic' })
  async confirm(
    @Param('id') id: string,
    @CurrentUser('id') doctorUserId: string,
  ) {
    return this.appointmentsService.confirmAppointment(id, doctorUserId);
  }

  @Patch(':id/reject')
  @Roles(UserRole.DOCTOR)
  @ApiOperation({ summary: 'Refuzare programare de către medic' })
  async reject(
    @Param('id') id: string,
    @CurrentUser('id') doctorUserId: string,
    @Body('reason') reason?: string,
  ) {
    return this.appointmentsService.rejectAppointment(id, doctorUserId, reason);
  }

  @Patch(':id/doctor-cancel')
  @Roles(UserRole.DOCTOR)
  @ApiOperation({ summary: 'Anulare programare viitoare de către medic' })
  async cancelAsDoctor(
    @Param('id') id: string,
    @CurrentUser('id') doctorUserId: string,
    @Body() body: unknown,
  ) {
    const { reason } = parseBody(cancelAppointmentSchema, body ?? {});
    return this.appointmentsService.cancelAppointmentAsDoctor(id, doctorUserId, reason);
  }

  @Patch(':id/doctor-reschedule')
  @Roles(UserRole.DOCTOR)
  @ApiOperation({ summary: 'Reprogramare de către medic a unei programări viitoare' })
  async rescheduleAsDoctor(
    @Param('id') id: string,
    @CurrentUser('id') doctorUserId: string,
    @Body() body: unknown,
  ) {
    const { startTime } = parseBody(rescheduleAppointmentSchema, body);
    return this.appointmentsService.rescheduleAppointmentAsDoctor(id, doctorUserId, startTime);
  }

  @Post(':id/notes')
  @Roles(UserRole.DOCTOR)
  @ApiOperation({ summary: 'Adăugare notițe de consultație, diagnostic și recomandări' })
  async addNotes(
    @Param('id') id: string,
    @CurrentUser('id') doctorUserId: string,
    @Body() body: unknown,
  ) {
    const validated = parseBody(consultationNoteSchema, body);
    return this.appointmentsService.addConsultationNote(id, doctorUserId, validated);
  }

  @Get(':id/notes')
  @Roles(UserRole.DOCTOR, UserRole.PATIENT)
  @ApiOperation({ summary: 'Citire notiță de consultație (medic: completă, pacient: fără notițe clinice)' })
  async getNotes(@Param('id') id: string, @CurrentUser('id') userId: string) {
    return this.appointmentsService.getConsultationNote(id, userId);
  }

  @Get(':id/patient-record')
  @Roles(UserRole.DOCTOR)
  @ApiOperation({ summary: 'Vizualizare dosar medical al pacientului din programare (medic)' })
  async getPatientRecord(@Param('id') id: string, @CurrentUser('id') doctorUserId: string) {
    return this.appointmentsService.getPatientMedicalRecord(id, doctorUserId);
  }

  @Delete(':id/notes')
  @HttpCode(204)
  @Roles(UserRole.DOCTOR)
  @ApiOperation({ summary: 'Ștergere notiță de consultație (medic)' })
  async deleteNotes(@Param('id') id: string, @CurrentUser('id') doctorUserId: string) {
    await this.appointmentsService.deleteConsultationNote(id, doctorUserId);
  }
}
