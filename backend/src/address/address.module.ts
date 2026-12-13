import { Module } from '@nestjs/common';

import { PrismaService } from '../prisma/prisma.service';

import { AddressController } from './address.controller';
import { CreateAddressService } from './services/create-address.service';
import { DeleteAddressService } from './services/delete-address.service';
import { FindAddressService } from './services/find-address.service';
import { UpdateAddressService } from './services/update-address.service';

@Module({
  controllers: [AddressController],
  providers: [
    PrismaService,
    FindAddressService,
    CreateAddressService,
    UpdateAddressService,
    DeleteAddressService,
  ],
  // FindAddressService.findOwned será usado pelo checkout
  exports: [FindAddressService],
})
export class AddressModule {}
