import {
  Body,
  Controller,
  Delete,
  Get,
  Param,
  ParseEnumPipe,
  ParseIntPipe,
  Patch,
  Post,
  Put,
  UseGuards,
} from '@nestjs/common';
import { SizeGrade } from '@prisma/client';

import { JwtAuthGuard } from '../auth/guards/jwt-auth.guard';
import { AdminGuard } from '../auth/guards/admin.guard';

import { CreateSizeDto } from './dto/create-size.dto';
import { UpdateSizeGradeDto } from './dto/update-size-grade.dto';
import { UpdateSizeDto } from './dto/update-size.dto';
import { CreateSizeService } from './services/create-size.service';
import { DeleteSizeService } from './services/delete-size.service';
import { FindSizeGradesService } from './services/find-size-grades.service';
import { FindSizeService } from './services/find-size.service';
import { UpdateSizeGradeService } from './services/update-size-grade.service';
import { UpdateSizeService } from './services/update-size.service';

@Controller('sizes')
export class SizeController {
  constructor(
    private readonly createSizeService: CreateSizeService,
    private readonly findSizeService: FindSizeService,
    private readonly updateSizeService: UpdateSizeService,
    private readonly deleteSizeService: DeleteSizeService,
    private readonly findSizeGradesService: FindSizeGradesService,
    private readonly updateSizeGradeService: UpdateSizeGradeService,
  ) {}

  @Get()
  findAll() {
    return this.findSizeService.findAll();
  }

  // Antes de ':id': senão "grades" seria lido como um id
  @UseGuards(JwtAuthGuard, AdminGuard)
  @Get('grades')
  findGrades() {
    return this.findSizeGradesService.execute();
  }

  @UseGuards(JwtAuthGuard, AdminGuard)
  @Put('grades/:grade')
  updateGrade(
    @Param('grade', new ParseEnumPipe(SizeGrade)) grade: SizeGrade,
    @Body() data: UpdateSizeGradeDto,
  ) {
    return this.updateSizeGradeService.execute(grade, data);
  }

  @Get(':id')
  findOne(@Param('id', ParseIntPipe) id: number) {
    return this.findSizeService.findOne(id);
  }

  @UseGuards(JwtAuthGuard, AdminGuard)
  @Post()
  create(@Body() data: CreateSizeDto) {
    return this.createSizeService.execute(data);
  }

  @UseGuards(JwtAuthGuard, AdminGuard)
  @Patch(':id')
  update(@Param('id', ParseIntPipe) id: number, @Body() data: UpdateSizeDto) {
    return this.updateSizeService.execute(id, data);
  }

  @UseGuards(JwtAuthGuard, AdminGuard)
  @Delete(':id')
  remove(@Param('id', ParseIntPipe) id: number) {
    return this.deleteSizeService.execute(id);
  }
}
