import { useNavigate } from "react-router-dom";
import { FiArrowLeft } from "react-icons/fi";

import {
  Button,
  Container,
  FormSection,
  Skeleton,
  SkeletonRegion,
} from "../../../../components/Ui";

import "./ProductForm.css";

// Mesmas seções do ProductForm, na mesma ordem
const SECOES = [
  ["Informações Básicas", "Nome, descrição e identificação do produto.", 4],
  ["Organização", "Relacionamentos do produto.", 4],
  ["Comercial", "Preço e informações comerciais.", 2],
  ["SEO", "Informações para mecanismos de busca.", 2],
];

/**
 * Formulário de produto em carregamento: título, "Voltar" e as seções reais,
 * com os campos no lugar dos inputs (o layout não pula quando os dados chegam).
 */
export default function ProductFormSkeleton({ title }) {
  const navigate = useNavigate();

  return (
    <Container className="product-form-page">
      <div className="product-form-header">
        <div>
          <h1>{title}</h1>

          <p>Cadastre todas as informações do produto.</p>
        </div>

        <div className="product-form-actions">
          <Button
            type="button"
            variant="outlined"
            color="secondary"
            startIcon={<FiArrowLeft />}
            onClick={() => navigate("/admin/products")}
          >
            Voltar
          </Button>
        </div>
      </div>

      <SkeletonRegion
        label="Carregando produto..."
        className="product-form-body"
      >
        {SECOES.map(([titulo, descricao, campos]) => (
          <FormSection key={titulo} title={titulo} description={descricao}>
            <div className="product-form-skeleton-campos">
              {Array.from({ length: campos }, (_, campo) => (
                <div key={campo} className="product-form-skeleton-campo">
                  <Skeleton width="35%" height={14} />
                  <Skeleton variant="rect" height={46} radius={10} />
                </div>
              ))}
            </div>
          </FormSection>
        ))}
      </SkeletonRegion>
    </Container>
  );
}
