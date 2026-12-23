import { Body, Controller, Get, Param, Post, Query, UseGuards } from '@nestjs/common';
import { ApiOperation, ApiTags } from '@nestjs/swagger';
import { UserRole } from '@medconnect/shared';
import { CurrentUser } from '../../common/decorators/current-user.decorator';
import { Roles } from '../../common/decorators/roles.decorator';
import { JwtAuthGuard } from '../../common/guards/jwt-auth.guard';
import { RolesGuard } from '../../common/guards/roles.guard';
import { parseBody } from '../../common/validation/parse-body';
import { createReviewSchema, reviewListQuerySchema } from './reviews.schema';
import { ReviewsService } from './reviews.service';

@ApiTags('Recenzii')
@Controller()
export class ReviewsController {
  constructor(private readonly reviewsService: ReviewsService) {}

  @Post('reviews')
  @UseGuards(JwtAuthGuard, RolesGuard)
  @Roles(UserRole.PATIENT)
  @ApiOperation({ summary: 'Adăugare recenzie pentru o programare finalizată (Pacient)' })
  async create(@CurrentUser('id') patientId: string, @Body() body: unknown) {
    return this.reviewsService.createReview(patientId, parseBody(createReviewSchema, body));
  }

  @Get('doctors/:doctorId/reviews')
  @ApiOperation({ summary: 'Recenziile unui medic (public)' })
  async list(@Param('doctorId') doctorId: string, @Query() query: unknown) {
    return this.reviewsService.getDoctorReviews(doctorId, parseBody(reviewListQuerySchema, query));
  }
}
