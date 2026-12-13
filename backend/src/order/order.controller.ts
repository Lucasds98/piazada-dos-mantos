import {
  Body,
  Controller,
  Get,
  Param,
  ParseIntPipe,
  Patch,
  Post,
  Req,
  UseGuards,
} from '@nestjs/common';
import { Usuario } from '@prisma/client';

import { AdminGuard } from '../auth/guards/admin.guard';
import { JwtAuthGuard } from '../auth/guards/jwt-auth.guard';

import { CorrectTrackingEventDto } from './dto/correct-tracking-event.dto';
import { CreateOrderDto } from './dto/create-order.dto';
import { RegisterTrackingEventDto } from './dto/register-tracking-event.dto';
import { UpdateCarrierTrackingDto } from './dto/update-carrier-tracking.dto';
import { UpdateOrderStatusDto } from './dto/update-order-status.dto';
import { CorrectTrackingEventService } from './services/correct-tracking-event.service';
import { CreateOrderService } from './services/create-order.service';
import { FindOrderService } from './services/find-order.service';
import { RegisterTrackingEventService } from './services/register-tracking-event.service';
import { UpdateCarrierTrackingService } from './services/update-carrier-tracking.service';
import { UpdateOrderStatusService } from './services/update-order-status.service';

// request.user é o usuário carregado do banco pelo JwtStrategy
type AuthenticatedRequest = { user: Omit<Usuario, 'senha'> };

/**
 * Pedidos (CUSTOMER ou ADMIN). O dono vem sempre do token.
 * Consulta: CUSTOMER vê só os próprios pedidos (de outro usuário → 404);
 * ADMIN vê todos. O AdminGuard não é usado aqui porque bloquearia o
 * CUSTOMER; o escopo segue o mesmo critério (perfil ADMIN) no service.
 */
@UseGuards(JwtAuthGuard)
@Controller('orders')
export class OrderController {
  constructor(
    private readonly createOrderService: CreateOrderService,
    private readonly findOrderService: FindOrderService,
    private readonly registerTrackingEventService: RegisterTrackingEventService,
    private readonly correctTrackingEventService: CorrectTrackingEventService,
    private readonly updateOrderStatusService: UpdateOrderStatusService,
    private readonly updateCarrierTrackingService: UpdateCarrierTrackingService,
  ) {}

  @Get()
  findAll(@Req() req: AuthenticatedRequest) {
    return this.findOrderService.findAll(req.user);
  }

  @Get(':id')
  findOne(
    @Req() req: AuthenticatedRequest,
    @Param('id', ParseIntPipe) id: number,
  ) {
    return this.findOrderService.findOne(req.user, id);
  }

  @Post()
  create(@Req() req: AuthenticatedRequest, @Body() data: CreateOrderDto) {
    return this.createOrderService.execute(req.user, data);
  }

  /** ADMIN: altera o status interno (máquina de estados do backend). */
  @UseGuards(AdminGuard)
  @Patch(':id/status')
  updateStatus(
    @Req() req: AuthenticatedRequest,
    @Param('id', ParseIntPipe) id: number,
    @Body() data: UpdateOrderStatusDto,
  ) {
    return this.updateOrderStatusService.execute(req.user, id, data);
  }

  /** ADMIN: rastreio da transportadora (separado da timeline Piazada). */
  @UseGuards(AdminGuard)
  @Patch(':id/rastreio')
  updateCarrierTracking(
    @Param('id', ParseIntPipe) id: number,
    @Body() data: UpdateCarrierTrackingDto,
  ) {
    return this.updateCarrierTrackingService.execute(id, data);
  }

  /** ADMIN: registra a próxima etapa do acompanhamento Piazada. */
  @UseGuards(AdminGuard)
  @Post(':id/acompanhamento/eventos')
  registerTrackingEvent(
    @Req() req: AuthenticatedRequest,
    @Param('id', ParseIntPipe) id: number,
    @Body() data: RegisterTrackingEventDto,
  ) {
    return this.registerTrackingEventService.execute(req.user, id, data);
  }

  /** ADMIN: corrige a observação do ÚLTIMO evento do acompanhamento. */
  @UseGuards(AdminGuard)
  @Patch(':id/acompanhamento/eventos/ultimo')
  correctLastTrackingEvent(
    @Param('id', ParseIntPipe) id: number,
    @Body() data: CorrectTrackingEventDto,
  ) {
    return this.correctTrackingEventService.execute(id, data);
  }
}
