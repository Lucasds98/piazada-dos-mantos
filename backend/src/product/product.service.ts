import { Injectable } from '@nestjs/common';

import { CreateProductDto } from './dto/create-product.dto';
import { UpdateProductDto } from './dto/update-product.dto';

import { CreateProductService } from './services/create-product.service';
import { DeleteProductService } from './services/delete-product.service';
import { FindProductService } from './services/find-product.service';
import { UpdateProductService } from './services/update-product.service';

@Injectable()
export class ProductService {
  constructor(
    private readonly findProductService: FindProductService,
    private readonly createProductService: CreateProductService,
    private readonly updateProductService: UpdateProductService,
    private readonly deleteProductService: DeleteProductService,
  ) {}

  findAll(teamId?: number) {
    return this.findProductService.findAll(teamId);
  }

  findOne(id: number) {
    return this.findProductService.findOne(id);
  }

  create(data: CreateProductDto) {
    return this.createProductService.execute(data);
  }

  update(id: number, data: UpdateProductDto) {
    return this.updateProductService.execute(id, data);
  }

  remove(id: number) {
    return this.deleteProductService.execute(id);
  }
}
