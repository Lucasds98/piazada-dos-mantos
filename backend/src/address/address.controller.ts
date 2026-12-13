import {
  Body,
  Controller,
  Delete,
  Get,
  Param,
  ParseIntPipe,
  Patch,
  Post,
  Req,
  UseGuards,
} from '@nestjs/common';
import { Usuario } from '@prisma/client';

import { JwtAuthGuard } from '../auth/guards/jwt-auth.guard';

import { CreateAddressDto } from './dto/create-address.dto';
import { UpdateAddressDto } from './dto/update-address.dto';
import { CreateAddressService } from './services/create-address.service';
import { DeleteAddressService } from './services/delete-address.service';
import { FindAddressService } from './services/find-address.service';
import { UpdateAddressService } from './services/update-address.service';

// request.user é o usuário carregado do banco pelo JwtStrategy
type AuthenticatedRequest = { user: Omit<Usuario, 'senha'> };

/**
 * Endereços do usuário autenticado (CUSTOMER ou ADMIN).
 * O usuário vem sempre do token; endereços de outros usuários dão 404.
 */
@UseGuards(JwtAuthGuard)
@Controller('addresses')
export class AddressController {
  constructor(
    private readonly findAddressService: FindAddressService,
    private readonly createAddressService: CreateAddressService,
    private readonly updateAddressService: UpdateAddressService,
    private readonly deleteAddressService: DeleteAddressService,
  ) {}

  @Get()
  findAll(@Req() req: AuthenticatedRequest) {
    return this.findAddressService.findAll(req.user.id);
  }

  @Get(':id')
  findOne(
    @Req() req: AuthenticatedRequest,
    @Param('id', ParseIntPipe) id: number,
  ) {
    return this.findAddressService.findOne(req.user.id, id);
  }

  @Post()
  create(@Req() req: AuthenticatedRequest, @Body() data: CreateAddressDto) {
    return this.createAddressService.execute(req.user.id, data);
  }

  @Patch(':id')
  update(
    @Req() req: AuthenticatedRequest,
    @Param('id', ParseIntPipe) id: number,
    @Body() data: UpdateAddressDto,
  ) {
    return this.updateAddressService.execute(req.user.id, id, data);
  }

  @Delete(':id')
  remove(
    @Req() req: AuthenticatedRequest,
    @Param('id', ParseIntPipe) id: number,
  ) {
    return this.deleteAddressService.execute(req.user.id, id);
  }
}
