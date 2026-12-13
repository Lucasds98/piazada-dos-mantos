import { Injectable } from '@nestjs/common';

@Injectable()
export class HomeService {
  async getHome() {
    return {
      featured: [],
      newProducts: [],
      bestSellers: [],
      flashSale: [],
      clubs: [],
      brands: [],
    };
  }
}
