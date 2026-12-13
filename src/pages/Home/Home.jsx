import Benefits from "../../components/Benefits/Benefits";
import Brands from "../../components/Brands/Brands";
import Hero from "../../components/Hero/Hero";
import ProductSection from "../../components/ProductSection/ProductSection";
import "./Home.css";

export default function Home() {
  return (
    <>
      <Hero />

      <Benefits />

      <ProductSection />

      <Brands />
    </>
  );
}
