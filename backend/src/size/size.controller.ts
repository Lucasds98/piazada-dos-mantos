import {
  Body,
  Controller,
  Delete,
  Get,
  Param,
  ParseIntPipe,
  Patch,
  Post,
  UseGuards,
} from '@nestjs/common';

import { JwtAuthGuard } from '../auth/guards/jwt-auth.guard';
import { AdminGuard } from '../auth/guards/admin.guard';

import { CreateSizeDto } from './dto/create-size.dto';
import { UpdateSizeDto } from './dto/update-size.dto';
import { CreateSizeService } from './services/create-size.service';
import { DeleteSizeService } from './services/delete-size.service';
import { FindSizeService } from './services/find-size.service';
import { UpdateSizeService } from './services/update-size.service';

@Controller('sizes')
export class SizeController {
  constructor(
    private readonly createSizeService: CreateSizeService,
    private readonly findSizeService: FindSizeService,
    private readonly updateSizeService: UpdateSizeService,
    private readonly deleteSizeService: DeleteSizeService,
  ) {}

  @Get()
  findAll() {
    return this.findSizeService.findAll();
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
