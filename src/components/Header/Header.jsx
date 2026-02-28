import { Link, useNavigate } from "react-router-dom";
import { useState } from "react";

export default function Header() {

    const [busca, setBusca] = useState("");
    const navigate = useNavigate();

    function handleBuscar(e) {
        e.preventDefault();
        if (!busca.trim()) return;

        navigate(`/buscar?q=${encodeURIComponent(busca)}`);
        setBusca("");
    }
    return (
        <header className="header">
            <div className="container header-content">
                <div className="brand">
                    <img src="/images/logo.jpg" alt="Piazada dos Mantos" />
                    <div className="brand-text">
                        <h2>Piazada dos Mantos</h2>
                        <span>Catálogo de Camisas</span>
                    </div>
                </div>

                <nav>
                    <div className="menu-item">
                        <span>Brasil</span>
                        <div className="submenu submenu-level-1">
                            <div className="submenu-item">
                                <span>Série A</span>
                                <div className="submenu submenu-level-2">
                                    <Link to="/brasil/serie-a/athletico-paranaense">
                                        Athletico Paranaense
                                    </Link>
                                    <Link to="/brasil/serie-a/atletico-mg">Atlético-MG</Link>
                                    <Link to="/brasil/serie-a/bahia">Bahia</Link>
                                    <Link to="/brasil/serie-a/botafogo">Botafogo</Link>
                                    {/* <Link to="/brasil/serie-a/corinthians">Corinthians</Link>
                                    <Link to="/brasil/serie-a/coritiba">Coritiba</Link>
                                    <Link to="/brasil/serie-a/cruzeiro">Cruzeiro</Link>
                                    <Link to="/brasil/serie-a/flamengo">Flamengo</Link>
                                    <Link to="/brasil/serie-a/fluminense">Fluminense</Link>
                                    <Link to="/brasil/serie-a/gremio">Grêmio</Link>
                                    <Link to="/brasil/serie-a/internacional">Internacional</Link>
                                    <Link to="/brasil/serie-a/mirassol">Mirassol</Link>
                                    <Link to="/brasil/serie-a/palmeiras">Palmeiras</Link>
                                    <Link to="/brasil/serie-a/red-bull-bragantino">
                                        Red Bull Bragantino
                                    </Link>
                                    <Link to="/brasil/serie-a/remo">Remo</Link>
                                    <Link to="/brasil/serie-a/santos">Santos</Link>
                                    <Link to="/brasil/serie-a/sao-paulo">São Paulo</Link>
                                    <Link to="/brasil/serie-a/vasco-da-gama">Vasco da Gama</Link>
                                    <Link to="/brasil/serie-a/vitoria">Vitória</Link> */}
                                </div>
                            </div>

                            {/* <div className="submenu-item">
                                <span>Série B</span>

                                <div className="submenu submenu-level-2">
                                    <Link to="/brasil/serie-b/america-mineiro">
                                        América Mineiro
                                    </Link>
                                    <Link to="/brasil/serie-b/athletic">Athletic</Link>
                                    <Link to="/brasil/serie-b/atletico-goianiense">
                                        Atlético Goianiense
                                    </Link>
                                    <Link to="/brasil/serie-b/avai">Avaí</Link>
                                    <Link to="/brasil/serie-b/botafogo-sp">Botafogo-SP</Link>
                                    <Link to="/brasil/serie-b/crb">CRB</Link>
                                    <Link to="/brasil/serie-b/ceara">Ceará</Link>
                                    <Link to="/brasil/serie-b/criciuma">Criciúma</Link>
                                    <Link to="/brasil/serie-b/cuiaba">Cuiabá</Link>
                                    <Link to="/brasil/serie-b/fortaleza">Fortaleza</Link>
                                    <Link to="/brasil/serie-b/goias">Goiás</Link>
                                    <Link to="/brasil/serie-b/juventude">Juventude</Link>
                                    <Link to="/brasil/serie-b/londrina">Londrina</Link>
                                    <Link to="/brasil/serie-b/novorizontino">Novorizontino</Link>
                                    <Link to="/brasil/serie-b/nautico">Náutico</Link>
                                    <Link to="/brasil/serie-b/operario-pr">Operário PR</Link>
                                    <Link to="/brasil/serie-b/ponte-preta">Ponte Preta</Link>
                                    <Link to="/brasil/serie-b/sport">Sport</Link>
                                    <Link to="/brasil/serie-b/sao-bernardo">São Bernardo</Link>
                                    <Link to="/brasil/serie-b/vila-nova">Vila Nova</Link>
                                </div>
                            </div> */}

                            {/* <div className="submenu-item">
                                <span>Outros</span>

                                <div className="submenu submenu-level-2">
                                    <Link to="/brasil/outros/confianca">Confiança</Link>
                                    <Link to="/brasil/outros/paysandu">Paysandu</Link>
                                    <Link to="/brasil/outros/santa-cruz">Santa Cruz</Link>
                                </div>
                            </div> */}
                        </div>
                    </div>

                    {/* Inglaterra */}
                    {/* <div className="menu-item">
                        <span>Inglaterra</span>
                        <div className="submenu submenu-level-1">
                            <div className="submenu-item">
                                <span>Premier League</span>
                                <div className="submenu submenu-level-2">
                                    <Link to="/inglaterra/premier-league/arsenal">Arsenal</Link>
                                    <Link to="/inglaterra/premier-league/aston-villa">
                                        Aston Villa
                                    </Link>
                                    <Link to="/inglaterra/premier-league/bournemouth">
                                        Bournemouth
                                    </Link>
                                    <Link to="/inglaterra/premier-league/brentford">
                                        Brentford
                                    </Link>
                                    <Link to="/inglaterra/premier-league/brighton">Brighton</Link>
                                    <Link to="/inglaterra/premier-league/burnley">Burnley</Link>
                                    <Link to="/inglaterra/premier-league/chelsea">Chelsea</Link>
                                    <Link to="/inglaterra/premier-league/crystal-palace">
                                        Crystal Palace
                                    </Link>
                                    <Link to="/inglaterra/premier-league/everton">Everton</Link>
                                    <Link to="/inglaterra/premier-league/fulham">Fulham</Link>
                                    <Link to="/inglaterra/premier-league/leeds">Leeds</Link>
                                    <Link to="/inglaterra/premier-league/liverpool">
                                        Liverpool
                                    </Link>
                                    <Link to="/inglaterra/premier-league/manchester-city">
                                        Manchester City
                                    </Link>
                                    <Link to="/inglaterra/premier-league/manchester-united">
                                        Manchester United
                                    </Link>
                                    <Link to="/inglaterra/premier-league/newcastle">
                                        Newcastle
                                    </Link>
                                    <Link to="/inglaterra/premier-league/santos">
                                        Nottingham Forest
                                    </Link>
                                    <Link to="/inglaterra/premier-league/sunderland">
                                        Sunderland
                                    </Link>
                                    <Link to="/inglaterra/premier-league/tottenham">
                                        Tottenham
                                    </Link>
                                    <Link to="/inglaterra/premier-league/west-ham">West Ham</Link>
                                    <Link to="/inglaterra/premier-league/vasco-da-gama">
                                        Wolverhampton
                                    </Link>
                                </div>
                            </div>

                            <div className="submenu-item">
                                <span>Championship</span>

                                <div className="submenu submenu-level-2">
                                    <Link to="/inglaterra/championship/birmingham-city">
                                        Birmingham City
                                    </Link>
                                    <Link to="/inglaterra/championship/blackburn-rovers">
                                        Blackburn Rovers
                                    </Link>
                                    <Link to="/inglaterra/championship/coventry-city">
                                        Coventry City
                                    </Link>
                                    <Link to="/inglaterra/championship/leicester-city">
                                        Leicester City
                                    </Link>
                                    <Link to="/inglaterra/championship/hull-city">Hull City</Link>
                                    <Link to="/inglaterra/championship/sheffield-wednesday">
                                        Sheffield Wednesday
                                    </Link>
                                    <Link to="/inglaterra/championship/southampton">
                                        Southampton
                                    </Link>
                                </div>
                            </div>
                        </div>
                    </div> */}

                    {/* Espanha */}
                    {/* <div className="menu-item">
                        <span>Espanha</span>
                        <div className="submenu submenu-level-1">
                            <div className="submenu-item">
                                <span>La liga</span>
                                <div className="submenu submenu-level-2">
                                    <Link to="/espanha/la-liga/alaves">Alavés</Link>
                                    <Link to="/espanha/la-liga/aston-villa">Athletic Club</Link>
                                    <Link to="/espanha/la-liga/atletico-de-madrid">
                                        Atlético de Madrid
                                    </Link>
                                    <Link to="/espanha/la-liga/barcelona">Barcelona</Link>
                                    <Link to="/espanha/la-liga/celta-de-vigo">Celta de Vigo</Link>
                                    <Link to="/espanha/la-liga/elche">Elche</Link>
                                    <Link to="/espanha/la-liga/espanyol">Espanyol</Link>
                                    <Link to="/espanha/la-liga/getafe">Getafe</Link>
                                    <Link to="/espanha/la-liga/girona">Girona</Link>
                                    <Link to="/espanha/la-liga/levante">Levante</Link>
                                    <Link to="/espanha/la-liga/mallorca">Mallorca</Link>
                                    <Link to="/espanha/la-liga/osasuna">Osasuna</Link>
                                    <Link to="/espanha/la-liga/rayo-vallecano">
                                        Rayo Vallecano
                                    </Link>
                                    <Link to="/espanha/la-liga/real-betis">Real Betis</Link>
                                    <Link to="/espanha/la-liga/real-madrid">Real Madrid</Link>
                                    <Link to="/espanha/la-liga/real-oviedo">Real Oviedo</Link>
                                    <Link to="/espanha/la-liga/real-sociedad">Real Sociedad</Link>
                                    <Link to="/espanha/la-liga/sevilla-fc">Sevilla FC</Link>
                                    <Link to="/espanha/la-liga/valencia">Valencia</Link>
                                    <Link to="/espanha/la-liga/villareal">Villareal</Link>
                                </div>
                            </div>

                            <div className="submenu-item">
                                <span>Segunda División</span>

                                <div className="submenu submenu-level-2">
                                    <Link to="/espanha/segunda-division/albacete">Albacete</Link>
                                    <Link to="/espanha/segunda-division/burgos">Burgos</Link>
                                    <Link to="/espanha/segunda-division/cadiz">Cádiz</Link>
                                    <Link to="/espanha/segunda-division/cordoba">Córdoba</Link>
                                    <Link to="/espanha/segunda-division/deportivo-la-coruna">
                                        Deportivo La Coruña
                                    </Link>
                                    <Link to="/espanha/segunda-division/granada">Granada</Link>
                                    <Link to="/espanha/segunda-division/las Palmas">
                                        Las Palmas
                                    </Link>

                                    <Link to="/espanha/segunda-division/leganes">Leganes</Link>
                                    <Link to="/espanha/segunda-division/malaga">Malaga</Link>
                                    <Link to="/espanha/segunda-division/racing-de-santander">
                                        Racing de Santander
                                    </Link>
                                    <Link to="/espanha/segunda-division/real-valladolid">
                                        Real Valladolid
                                    </Link>
                                    <Link to="/espanha/segunda-division/real-zaragoza">
                                        Real Zaragoza
                                    </Link>
                                    <Link to="/espanha/segunda-division/sporting-gijon">
                                        Sporting Gijón
                                    </Link>
                                </div>
                            </div>

                            <div className="submenu-item">
                                <span>Segunda División</span>

                                <div className="submenu submenu-level-2">
                                    <Link to="/espanha/segunda-division/cartagena">
                                        Cartagena
                                    </Link>
                                    <Link to="/espanha/segunda-division/hercules">Hércules</Link>
                                    <Link to="/espanha/segunda-division/real-murcia">
                                        Real Murcia
                                    </Link>
                                    <Link to="/espanha/segunda-division/tenerife-fc">
                                        Tenerife fc
                                    </Link>
                                </div>
                            </div>
                        </div>
                    </div> */}

                    {/* Italia */}
                    {/* <div className="menu-item">
                        <span>Itália</span>

                        <div className="submenu submenu-level-1">
                            <div className="submenu-item">
                                <span>Série A TIM</span>

                                <div className="submenu submenu-level-2">
                                    <Link to="/italia/serie-a/atalanta">Atalanta</Link>
                                    <Link to="/italia/serie-a/bolonha">Bolonha</Link>
                                    <Link to="/italia/serie-a/cagliari">Cagliari</Link>
                                    <Link to="/italia/serie-a/como">Como</Link>
                                    <Link to="/italia/serie-a/cremonese">Cremonese</Link>
                                    <Link to="/italia/serie-a/fiorentina">Fiorentina</Link>
                                    <Link to="/italia/serie-a/genoa">Genoa</Link>
                                    <Link to="/italia/serie-a/hellas-verona">Hellas Verona</Link>
                                    <Link to="/italia/serie-a/internazionale">
                                        Internazionale
                                    </Link>
                                    <Link to="/italia/serie-a/juventus">Juventus</Link>
                                    <Link to="/italia/serie-a/lecce">Lecce</Link>
                                    <Link to="/italia/serie-a/lazio">Lázio</Link>
                                    <Link to="/italia/serie-a/milan">Milan</Link>
                                    <Link to="/italia/serie-a/napoli">Napoli</Link>
                                    <Link to="/italia/serie-a/parma">Parma</Link>
                                    <Link to="/italia/serie-a/pisa">Pisa</Link>
                                    <Link to="/italia/serie-a/roma">Roma</Link>
                                    <Link to="/italia/serie-a/sassuolo">Sassuolo</Link>
                                    <Link to="/italia/serie-a/torino">Torino</Link>
                                    <Link to="/italia/serie-a/udinese">Udinese</Link>
                                </div>
                            </div>

                            <div className="submenu-item">
                                <span>Outros</span>

                                <div className="submenu submenu-level-2">
                                    <Link to="/italia/outros/bari">Bari</Link>
                                    <Link to="/italia/outros/brescia">Brescia</Link>
                                    <Link to="/italia/outros/sampdoria">Sampdoria</Link>
                                    <Link to="/italia/outros/venezia">Venezia</Link>
                                </div>
                            </div>
                        </div>
                    </div> */}

                    {/* Alemanha */}
                    {/* <div className="menu-item">
                        <span>Alemanha</span>

                        <div className="submenu submenu-level-1">
                            <div className="submenu-item">
                                <span>Bundesliga</span>
                                <div className="submenu submenu-level-2">
                                    <Link to="/alemanha/bundesliga/fc-heidenheim-1846">
                                        1. FC Heidenheim 1846
                                    </Link>
                                    <Link to="/alemanha/bundesliga/augsburg">Augsburg</Link>
                                    <Link to="/alemanha/bundesliga/bayer-leverkusen">
                                        Bayer Leverkusen
                                    </Link>
                                    <Link to="/alemanha/bundesliga/bayern-munich">
                                        Bayern Munich
                                    </Link>
                                    <Link to="/alemanha/bundesliga/borussia-dortmund">
                                        Borussia Dortmund
                                    </Link>
                                    <Link to="/alemanha/bundesliga/borussia-monchengladbach">
                                        Borussia Monchengladbach
                                    </Link>
                                    <Link to="/alemanha/bundesliga/colonia">Colônia</Link>
                                    <Link to="/alemanha/bundesliga/eintracht-frankfurt">
                                        Eintracht Frankfurt
                                    </Link>
                                    <Link to="/alemanha/bundesliga/internazionale">
                                        Internazionale
                                    </Link>
                                    <Link to="/alemanha/bundesliga/freiburg">Freiburg</Link>
                                    <Link to="/alemanha/bundesliga/hamburg-sv">Hamburg SV</Link>
                                    <Link to="/alemanha/bundesliga/hoffenheim">Hoffenheim</Link>
                                    <Link to="/alemanha/bundesliga/mainz">Mainz</Link>
                                    <Link to="/alemanha/bundesliga/rb-leipzig">RB Leipzig</Link>
                                    <Link to="/alemanha/bundesliga/st-pauli">St Pauli</Link>
                                    <Link to="/alemanha/bundesliga/union-berlin">
                                        Union Berlin
                                    </Link>
                                    <Link to="/alemanha/bundesliga/vfb-stuttgart">
                                        VfB Stuttgart
                                    </Link>
                                    <Link to="/alemanha/bundesliga/werder-bremen">
                                        Werder Bremen
                                    </Link>
                                    <Link to="/alemanha/bundesliga/wolfsburg">Wolfsburg</Link>
                                </div>
                            </div>

                            <div className="submenu-item">
                                <span>Outros</span>

                                <div className="submenu submenu-level-2">
                                    <Link to="/alemanha/outros/fc-nurnberg">FC Nürnberg</Link>
                                    <Link to="/alemanha/outros/schalke-04">Schalke 04</Link>
                                </div>
                            </div>
                        </div>
                    </div> */}

                    {/* Argentina */}
                    {/* <div className="menu-item">
                        <span>Argentina</span>

                        <div className="submenu submenu-level-1">
                            <div className="submenu-item">
                                <span>Liga Profesional</span>

                                <div className="submenu submenu-level-2">
                                    <Link to="/argentina/apertura/boca-juniors">
                                        Boca Juniors
                                    </Link>
                                    <Link to="/argentina/apertura/independiente">
                                        Independiente
                                    </Link>
                                    <Link to="/argentina/apertura/racing-club">Racing Club</Link>
                                    <Link to="/argentina/apertura/river-plate">River Plate</Link>
                                    <Link to="/argentina/apertura/san-lorenzo">San Lorenzo</Link>
                                </div>
                            </div>
                        </div>
                    </div> */}

                    {/* Portugal */}
                    {/* <div className="menu-item">
                        <span>Portugal</span>
                        <div className="submenu submenu-level-1">
                            <div className="submenu-item">
                                <span>Liga de Portugal</span>

                                <div className="submenu submenu-level-2">
                                    <Link to="/portugal/liga-de-portugal/alverca">Alverca</Link>
                                    <Link to="/portugal/liga-de-portugal/benfica">Benfica</Link>
                                    <Link to="/portugal/liga-de-portugal/braga">Braga</Link>
                                    <Link to="/portugal/liga-de-portugal/famalicao">
                                        Famalicão
                                    </Link>
                                    <Link to="/portugal/liga-de-portugal/fc-porto">FC Porto</Link>
                                    <Link to="/portugal/liga-de-portugal/sporting-cp">
                                        Sporting CP
                                    </Link>
                                </div>
                            </div>
                        </div>
                    </div> */}

                    {/* França */}
                    {/* <div className="menu-item">
                        <span>França</span>

                        <div className="submenu submenu-level-1">
                            <div className="submenu-item">
                                <span>Ligue 1</span>

                                <div className="submenu submenu-level-2">
                                    <Link to="/franca/liga-1/cannes">Cannes</Link>
                                    <Link to="/franca/liga-1/lyon">Lyon</Link>
                                    <Link to="/franca/liga-1/monaco">Monaco</Link>
                                    <Link to="/franca/liga-1/olympique-de-marseille">
                                        Olympique de Marseille
                                    </Link>
                                    <Link to="/franca/liga-1/psg">PSG</Link>
                                    <Link to="/franca/liga-1/Nice">Nice</Link>
                                </div>
                            </div>
                        </div>
                    </div> */}

                    {/* Holanda */}
                    {/* <div className="menu-item">
                        <span>Holanda</span>

                        <div className="submenu submenu-level-1">
                            <div className="submenu-item">
                                <span>Eredivise</span>
                                <div className="submenu submenu-level-2">
                                    <Link to="/holanda/eredivise/ajax">Ajax</Link>
                                    <Link to="/holanda/eredivise/feyenoord">Feyenoord</Link>
                                    <Link to="/holanda/eredivise/psv">Psv</Link>
                                </div>
                            </div>
                        </div>
                    </div> */}

                    {/* Chile */}
                    {/* <div className="menu-item">
                        <span>Chile</span>

                        <div className="submenu submenu-level-1">
                            <div className="submenu-item">
                                <span>Liga de Primera</span>

                                <div className="submenu submenu-level-2">
                                    <Link to="/chile/liga-de-primeira/colo-colo">Colo Colo</Link>
                                    <Link to="/chile/liga-de-primeira/celtic">Celtic</Link>
                                    <Link to="/chile/liga-de-primeira/universidad-catolica">
                                        Universidad Católica
                                    </Link>
                                    <Link to="/chile/liga-de-primeira/universidad-de-chile">
                                        Universidad de Chile
                                    </Link>
                                </div>
                            </div>
                        </div>
                    </div> */}

                    {/* EUA */}
                    {/* <div className="menu-item">
                        <span>Estados Unidos</span>

                        <div className="submenu submenu-level-1">
                            <div className="submenu-item">
                                <span>MLS</span>

                                <div className="submenu submenu-level-2">
                                    <Link to="/eua/mls/atlanta-united">Atlanta United</Link>
                                    <Link to="/eua/mls/austin-fc">Austin FC</Link>
                                    <Link to="/eua/mls/charlotte-fc">Charlotte FC</Link>
                                    <Link to="/eua/mls/d-c-united">D.C. United</Link>
                                    <Link to="/eua/mls/inter-miami">Inter Miami</Link>
                                    <Link to="/eua/mls/la-galaxy">LA Galaxy</Link>
                                    <Link to="/eua/mls/los-angeles">Los Angeles</Link>
                                    <Link to="/eua/mls/new-york-city">New York City</Link>
                                    <Link to="/eua/mls/new-york-red-bulls">
                                        New York Red Bulls
                                    </Link>
                                    <Link to="/eua/mls/orlando-city">Orlando City</Link>
                                    <Link to="/eua/mls/san-diego">San Diego</Link>
                                </div>
                            </div>
                        </div>
                    </div> */}

                    {/* Escocia */}
                    {/* <div className="menu-item">
                        <span>Escócia</span>

                        <div className="submenu submenu-level-1">
                            <div className="submenu-item">
                                <span>Scottish League</span>

                                <div className="submenu submenu-level-2">
                                    <Link to="/escocia/scottish-league/aberdeen">Aberdeen</Link>
                                    <Link to="/escocia/scottish-league/celtic">Celtic</Link>
                                    <Link to="/escocia/scottish-league/rangers">Rangers</Link>
                                </div>
                            </div>
                        </div>
                    </div> */}

                    {/* México */}
                    {/* <div className="menu-item">
                        <span>México</span>

                        <div className="submenu submenu-level-1">
                            <div className="submenu-item">
                                <span>Liga MX</span>

                                <div className="submenu submenu-level-2">
                                    <Link to="/mexico/liga-mx/america-do-mexico">
                                        América do México
                                    </Link>
                                    <Link to="/mexico/liga-mx/Atlas">Atlas</Link>
                                    <Link to="/mexico/liga-mx/charlotte-fc">Charlotte FC</Link>
                                    <Link to="/mexico/liga-mx/cruz-azul">Cruz Azul</Link>
                                    <Link to="/mexico/liga-mx/guadalajara">Guadalajara</Link>
                                    <Link to="/mexico/liga-mx/monterrey">Monterrey</Link>
                                    <Link to="/mexico/liga-mx/necaxa">Necaxa</Link>
                                    <Link to="/mexico/liga-mx/pumas">Pumas</Link>
                                    <Link to="/mexico/liga-mx/tigres">Tigres</Link>
                                </div>
                            </div>
                        </div>
                    </div> */}

                    {/* COPA */}
                    {/* <div className="menu-item">
                        <span>2026 FIFA World cup</span>

                        <div className="submenu submenu-level-1">
                            <div className="submenu-item">
                                <span>Seleções</span>

                                <div className="submenu submenu-level-2">
                                    <Link to="/selecoes/africa-do-sul">África do Sul</Link>
                                    <Link to="/selecoes/albania">Albânia</Link>
                                    <Link to="/selecoes/argelia">Argélia</Link>
                                    <Link to="/selecoes/australia">Austrália</Link>
                                    <Link to="/selecoes/austria">Áustria</Link>
                                    <Link to="/selecoes/belgica">Bélgica</Link>
                                    <Link to="/selecoes/brasil">Brasil</Link>
                                    <Link to="/selecoes/cabo-verde">Cabo Verde</Link>
                                    <Link to="/selecoes/canada">Canadá</Link>
                                    <Link to="/selecoes/camaroes">Camarões</Link>
                                    <Link to="/selecoes/colombia">Colômbia</Link>
                                    <Link to="/selecoes/coreia-do-sul">Coreia do Sul</Link>
                                    <Link to="/selecoes/costa-do-marfim">Costa do Marfim</Link>
                                    <Link to="/selecoes/croacia">Croácia</Link>
                                    <Link to="/selecoes/egito">Egito</Link>
                                    <Link to="/selecoes/espanha">Espanha</Link>
                                    <Link to="/selecoes/estados-unidos">Estados Unidos</Link>
                                    <Link to="/selecoes/franca">França</Link>
                                    <Link to="/selecoes/gana">Gana</Link>
                                    <Link to="/selecoes/inglaterra">Inglaterra</Link>
                                    <Link to="/selecoes/ira">Irã</Link>
                                    <Link to="/selecoes/japao">Japão</Link>
                                    <Link to="/selecoes/marrocos">Marrocos</Link>
                                    <Link to="/selecoes/mexico">México</Link>
                                    <Link to="/selecoes/nova-zelandia">Nova Zelândia</Link>
                                    <Link to="/selecoes/paraguai">Paraguai</Link>
                                    <Link to="/selecoes/portugal">Portugal</Link>
                                    <Link to="/selecoes/qatar">Qatar</Link>
                                    <Link to="/selecoes/senegal">Senegal</Link>
                                    <Link to="/selecoes/suecia">Suécia</Link>
                                    <Link to="/selecoes/suica">Suíça</Link>
                                    <Link to="/selecoes/tunisia">Tunísia</Link>
                                    <Link to="/selecoes/uruguai">Uruguai</Link>
                                    <Link to="/selecoes/uzbequistao">Uzbequistão</Link>
                                </div>
                            </div>
                        </div>
                    </div> */}
                </nav>
                <form className="header-search" onSubmit={handleBuscar}>
                    <input
                        type="text"
                        placeholder="Buscar camisa..."
                        value={busca}
                        onChange={(e) => setBusca(e.target.value)}
                    />
                </form>
            </div>
        </header>
    );
}

