# Pissarra

Una pissarra blanca virtual inspirada en [Excalidraw](https://excalidraw.com), per fer esbossos, diagrames i esquemes amb aspecte de dibuix fet a mà.

**Versió actual: 1.39.1** · [Registre de canvis](CHANGELOG.md)

Està feta amb **HTML, CSS i JavaScript purs**: sense frameworks i sense cap pas de compilació. L'única llibreria és [polygon-clipping](https://github.com/mfogel/polygon-clipping) (llicència MIT), inclosa dins del projecte, per fusionar formes; l'única cosa externa, opcional, és una lletra de Google Fonts. Només cal obrir `index.html` al navegador.

---

## Característiques

**Dibuix**
- Rectangles (cantonades rectes o arrodonides), rombes i el·lipses.
- **Monotesel·les aperiòdiques, les «rajoles einstein»** (eina `J`): peces amb què es pot enrajolar el pla sense forats ni encavalcaments, però mai de manera periòdica (el patró no es repeteix mai). Són de la família Tile(a,b) descoberta per David Smith, Joseph Samuel Myers, Craig S. Kaplan i Chaim Goodman-Strauss (2023); totes tenen els mateixos angles i només canvia la longitud de les arestes:
  - **Barret** (*hat*, Tile(1, √3)): un polikite de 8 estels. Només enrajola el pla si també es fan servir barrets **reflectits** (en un enrajolat gran, aproximadament 1 de cada 7,85).
  - **Tortuga** (*turtle*, Tile(√3, 1)): un polikite de 10 estels, amb la mateixa propietat.
  - **Espectre** (*spectre*, Tile(1, 1)): enrajola el pla de manera aperiòdica **sense reflexions**.
  
  En triar l'eina, la secció **«Peça aperiòdica»** del panell permet triar-ne una (amb una peça seleccionada, la canvia mantenint l'amplada i el centre). Un clic en crea una de 160 px d'amplada; arrossegant, de la mida que vulguis, i amb `Maj`, amb les seves proporcions naturals. Per obtenir-ne la versió reflectida, **inverteix-la** (`Maj+H`). Són polígons com els altres: tenen fons, emplenat, traç «a mà», ombra, colors per costat (13 costats), s'hi enganxen fletxes, es poden fusionar i «Ajunta per la forma» les fa encaixar.
  - **Crea un mosaic…** (al mateix panell) insereix un fragment d'enrajolat aperiòdic de **barrets** o d'**espectres**, de 30, 100 o 300 peces, amb una vista prèvia. Els barrets es generen amb la construcció per metapeces H, T, P i F i els espectres, per substitució, seguint els algorismes publicats per Craig S. Kaplan. Amb «Per tipus», cada peça té el color del seu grup (els barrets reflectits, en blau intens); amb «Estil actual», el fons i el traç del panell. Les peces s'insereixen **agrupades** (opcional) i seleccionades, al centre de la pantalla; es desfà amb `Ctrl+Z`.
  - Els fragments que genera s'han comprovat amb mostreig fi: cap encavalcament i cap forat, i la proporció de barrets reflectits coincideix amb la teòrica. No hi ha mosaic de tortugues.
- **Colors per costat** a les figures geomètriques (polígons, rombes i rectangles de cantonades rectes): amb una sola figura seleccionada, la secció **«Costats»** del panell en mostra un dibuix petit. Toca un costat o diversos (o «Tots») i el color que triïs a «Traç» (paleta o selector) s'aplica **només a aquests costats**; el quadre ratllat de «Traç» els **treu la línia**. Els costats triats es remarquen al llenç. Amb «Cap» tornes a canviar el traç de tota la figura, i «Restableix» posa tots els costats del color de la figura. Els colors es mantenen en girar, redimensionar, invertir (cada costat va al seu mirall) i en canviar el nombre de cares; surten a les exportacions PNG i SVG.
- **Polígons regulars** (`K`): en triar l'eina, el panell mostra «Cares del polígon», amb botons per a 3, 4, 5, 6 i 8 cares i un camp per escriure'n de 3 a 24. **Per defecte, 5 cares (un pentàgon)**; l'últim nombre triat es recorda per als següents. La primera vegada que tries l'eina, un avís recorda on es canvia. Arrossegant es dibuixa ajustat a la caixa i amb `Maj`, amb proporcions iguals. Amb un polígon seleccionat, canviar les cares el redibuixa (es desfà amb `Ctrl+Z`). Tenen fons, emplenat, gruix, traç «a mà», ombra, s'hi poden enganxar fletxes (que n'agafen el contorn real), es poden fusionar i pintar amb el pot.
- Fletxes i línies; es poden corbar afegint punts intermedis.
- Llapis a mà alçada. Si el traç **es tanca** (l'inici toca el final, un extrem torna a tocar el traç o el traç es creua), la zona tancada pot tenir **fons**, com les formes: color del panell «Fons» i emplenat sòlid, ratllat o creuat. Si hi ha diverses zones tancades, s'omple la més gran; les cues que sobresurten no s'omplen. Es veu mentre dibuixes, i un traç obert amb color de fons no en mostra fins que es tanca. Amb fons, també es pot seleccionar clicant-ne l'interior.
- Text de diverses línies, amb tres tipus de lletra (a mà, normal i de codi), quatre mides i alineació.
- **Pòsits** (notes adhesives, `N`): un clic crea un pòsit de 200 × 200 i ja s'hi pot escriure; arrossegant, se'n tria la mida. El text salta de línia sol per ajustar-se a l'amplada i, si no hi cap, el pòsit s'allarga cap avall (no s'encongeix sol: es pot fer més petit amb les nanses fins on hi càpiga el text). Per tornar-lo a editar: doble clic, `Retorn` o «Edita el text» del menú contextual. El color del pòsit és el **Fons** del panell (groc per defecte; no pot ser transparent) i el text fa servir el color del **Traç**, el tipus de lletra, la mida i l'alineació del text. Es poden moure, girar, agrupar, enganxar-hi fletxes, pintar amb el pot i exportar com qualsevol altre element. Un pòsit buit no s'esborra.
- Imatges: des del botó, arrossegant un fitxer o enganxant-les del porta-retalls.
- **Bloquejar elements** (`Ctrl+Maj+L`, el botó del cadenat de la secció «Accions» o «Bloqueja» del menú contextual): l'element queda fix i ja no es pot seleccionar (ni amb un clic, ni amb el requadre, ni amb `Ctrl+A`), moure, redimensionar, esborrar (tampoc amb la goma) ni pintar amb el pot. Els clics hi passen a través, així que és útil per a fons i plantilles.
  - En passar-hi per sobre amb l'eina Selecció es marca amb una línia discontínua i un cadenat; el primer clic a sobre recorda com desbloquejar-lo.
  - Per desbloquejar: clic dret (o toc llarg) a sobre → «Desbloqueja» (un grup es desbloqueja sencer i queda seleccionat). «Desbloqueja-ho tot» surt al menú contextual del llenç, i `Ctrl+Maj+L` sense res seleccionat també ho desbloqueja tot.
  - Les fletxes s'hi poden enganxar i el comptagotes en pot agafar el color. En moure un marc, el contingut bloquejat de dins no es mou.
  - El que s'enganxa o s'insereix des de la llibreria arriba desbloquejat; els elements `locked` dels fitxers de l'Excalidraw es mantenen bloquejats. Bloquejar i desbloquejar es poden desfer.
- **Enllaços als elements** (com a l'Excalidraw): selecciona un element i prem `Ctrl+K`, el botó d'enllaç de la secció «Accions» del panell o «Afegeix un enllaç…» del menú contextual. N'hi ha prou d'escriure `exemple.cat` (s'hi afegeix `https://`) o una adreça de correu (es converteix en `mailto:`); s'accepten adreces `http`, `https`, `mailto` i `tel`, i qualsevol altra cosa (com `javascript:`) es rebutja. `Retorn` o un clic fora desa, `Esc` cancel·la i deixar-lo buit el treu.
  - Els elements amb enllaç mostren un **botonet** a la cantonada superior dreta: en passar-hi per sobre se'n veu l'adreça i amb un clic (o un toc) s'obre en una pestanya nova.
  - Quan l'element està seleccionat, a sota apareix una barra amb l'adreça (clicable) i els botons per editar-la o treure-la. Al menú contextual també hi ha «Obre l'enllaç», «Edita l'enllaç…» i «Treu l'enllaç».
  - L'enllaç es desa amb el dibuix (fitxer, navegador i enllaç per compartir), es copia i es duplica amb l'element i es manté a l'exportació **SVG** (l'element és clicable). Al PNG no hi surt.
  - Cada enllaç és d'un sol element: per posar-ne un a un element d'un grup, fes doble clic al grup i tria'l.
- Goma d'esborrar.
- **Pot de pintura** (`B`): pinta els elements sobre els quals fas clic (o arrossegues) amb el color triat al panell. A «Pinta» tries si pinta el **fons** (rectangles, rombes, el·lipses, pòsits i traços de llapis tancats, amb l'estil d'emplenat triat; n'hi ha prou de fer clic a l'interior, encara que la forma no tingui fons) o el **traç** (també línies, fletxes, llapis i text). Cada arrossegada és un sol pas de l'historial. Amb `Alt`+clic agafa el color de sota i el fa servir per pintar.
- **Comptagotes** (`I`): agafa el color d'un element (el fons, si fas clic a l'interior d'una forma amb fons; si no, el traç), d'un punt d'una imatge o, si no hi ha res, el fons de la pissarra. El color passa a ser el color de fons o de traç actual (el que faran servir el pot i les eines de dibuix) i es torna a l'eina anterior. El color agafat és el desat, no el que es veu en tema fosc, de manera que és coherent en tots dos temes.
- Amb el pot i el comptagotes, l'element que es pintarà o del qual s'agafarà el color es ressalta en passar-hi per sobre.
- Traç "a mà" generat pel propi programa, amb tres nivells: net, natural i desmanegat. Cada element té una llavor aleatòria, de manera que el dibuix no tremola quan es mou.

**Estil**
- Color del traç i del fons (paleta i color personalitzat).
- **Selector de color propi**, en lloc de la finestra del sistema (botó de l'arc de Sant Martí, «Més colors…»). Serveix per al traç, el fons dels elements i el fons de la pissarra, i té:
  - una paleta de 11 tons × 6 intensitats (colors [Open Color](https://yeun.github.io/open-color/), la mateixa família que fa servir l'Excalidraw), més transparent o «per defecte», tinta i blanc;
  - els colors recents (els últims 11, desats al navegador);
  - un quadre de saturació i brillantor amb una barra de to;
  - el codi hexadecimal (accepta `#abc` i `#aabbcc`) i una mostra de com es veurà;
  - un comptagotes per agafar el color d'un element o de la pissarra (funciona a tots els navegadors).
  
  Els canvis es veuen a l'instant i queden com un sol pas de l'historial en tancar el selector (`Esc`, la creu o un clic fora). Funciona amb ratolí, teclat (fletxes al quadre de color) i dit; al mòbil s'obre com un full a la part inferior.
- Traç transparent per als rectangles, rombes i el·lipses (per fer formes només amb fons). No s'aplica a línies, fletxes, llapis ni text, perquè quedarien invisibles. Si una forma es queda sense traç ni fons, a l'editor es mostra amb una vora discontínua tènue per poder-la trobar; aquesta vora no surt a les exportacions.
- Emplenat ratllat, quadriculat o sòlid.
- **Gruix** del traç amb tres botons (prim, 1 px; mitjà, 2 px; gruixut, 4 px) o **escrivint-lo** al camp del costat: de 0,5 a 100 px, amb decimals (en passos de 0,5 amb les fletxes del camp). Mentre l'escrius el canvi es veu en directe, i amb `Retorn` (o en sortir del camp) queda desat com un sol pas de l'historial i el teclat torna a la pissarra. Val per a formes, línies, fletxes i llapis, als elements seleccionats i als nous que dibuixis.
- **Traç a mà** amb tres botons (net, 0; natural, 1; desmanegat, 2) o **escrivint-ne el valor** al camp del costat: de 0 a 10, amb decimals (passos de 0,5 amb les fletxes del camp). Com més alt, més tremola el traç; funciona igual que el camp del gruix.
- Traç continu / discontinu / puntejat i opacitat.
- **Mosaic de qualsevol element** (botó de la quadrícula a «Accions», també a la barra d'accions, o «Mosaic…» del menú contextual): repeteix l'element, el grup o la selecció en **files × columnes** (de 1 a 60 cadascuna; fins a 5.000 elements en total). El diàleg té una **vista prèvia** amb els elements de veritat i demana:
  - **Files** i **Columnes** (l'original és la primera peça, a dalt a l'esquerra; les altres en són còpies).
  - **Espai** entre peces, en píxels.
  - **Disposició**: **Graella** (files i columnes alineades), **Maó** (cada fila desplaçada mitja peça) i, si la forma ho permet, **Encaixat**: **triangles** alternats cap amunt i cap avall, **hexàgons** en bresca, **rombes** encaixats i **cercles** al portell (files desplaçades i més juntes). L'encaix es proposa sol (sense espai) quan l'element és un triangle, un hexàgon, un rombe o una el·lipse sense girar.
  - **Agrupa el mosaic** (per defecte): l'original i les còpies queden en un grup.
  
  Les còpies conserven l'estil, la imatge de fons, l'enllaç i les fletxes enganxades entre elements de la mateixa peça; cada còpia té el seu propi traç «a mà». Tot el mosaic queda seleccionat i es desfà amb un sol `Ctrl+Z`. Per als barrets i els espectres hi ha, a més, el mosaic aperiòdic de l'eina Einstein.
- **Retallar imatges i elements** (retall rectangular per qualsevol costat): amb una imatge seleccionada, **doble clic**, `Retorn`, el botó de retallar d'«Accions» o «Retalla» del menú contextual. Apareix el requadre del retall amb **nanses a les cantonades i als costats**: arrossega-les per treure part de la imatge per l'esquerra, la dreta, dalt o baix (amb `Maj` a les cantonades, es mantenen les proporcions). La part que queda fora es veu esvaïda i, arrossegant l'interior, mous el requadre per triar quina part de la imatge es veu. Es retalla també amb imatges girades o invertides. S'acaba amb **Fet**, `Retorn`, `Esc` o un clic fora; **Restableix** torna a mostrar tota la imatge. El retall **no esborra res**: la imatge original es conserva i es pot tornar a retallar o restablir quan vulguis («Restableix el retall» del menú contextual); tot el retall compta com un sol pas de l'historial. Per retallar **qualsevol altre element** (o diversos), «Retalla (com a imatge)» primer el converteix en imatge (com «Converteix en imatge») i després entra al mode de retall; `Ctrl+Z` ho desfà. El retall es manté en canviar la mida, en exportar a PNG i SVG, en copiar i a la llibreria.
- **Imatge de fons als elements**: rectangles, el·lipses, rombes, polígons (també les monotesel·les), formes fusionades i traços de llapis tancats es poden **omplir amb una imatge**, retallada amb la forma de l'element. Amb l'element (o diversos) seleccionat, la secció **«Imatge de fons»** del panell (o «Imatge de fons…» del menú contextual) obre el selector de fitxers. Després pots triar com s'ajusta: **Cobreix** (omple tota la forma i retalla el que sobra; per defecte), **Ajusta** (tota la imatge a dins), **Estira** (ocupa tota la caixa sense mantenir les proporcions) o **Mosaic** (la imatge es repeteix, amb un control de **mida** del 10 % al 400 %). La imatge gira, es redimensiona i es mou amb l'element, i sota seu es veu el color de fons, si n'hi ha (útil amb «Ajusta» o amb imatges transparents). Amb imatge, l'interior de la forma es pot clicar per seleccionar-la. Es pot canviar o treure en qualsevol moment (botó de la paperera o «Treu la imatge de fons»), i tot es desfà amb `Ctrl+Z`. Les imatges grans es redueixen a 1.600 px i, si no tenen transparència, es desen en JPEG, per ocupar poc. Surten a les exportacions PNG i SVG (amb `clipPath` i, en mosaic, `pattern`), viatgen amb el dibuix en desar, compartir (si hi inclous les imatges), copiar entre pissarres i a la llibreria. No canvien amb el tema fosc.
- **Ombres** per a qualsevol element (formes, línies, fletxes, llapis, text, pòsits i imatges): sense ombra, **suau** o **marcada**, des de la secció «Ombra» del panell o del menú contextual. S'aplica als elements seleccionats i queda com a opció per als elements nous que dibuixis després. Els pòsits en guarden una de pròpia: per defecte, ombra suau (es pot treure). L'ombra fa una sola silueta per element (fons i traç junts), surt a les exportacions PNG i SVG (en SVG, amb un filtre `feDropShadow`) i en tema fosc és més intensa perquè es vegi.

**Edició**
- Selecció individual, múltiple (Maj + clic) o per àrea.
- Moure, canviar la mida (amb Maj per mantenir les proporcions) i editar els punts de línies i fletxes.
- **Girar** qualsevol element o selecció amb la nansa rodona (amb Maj, en passos de 15°; s'enganxa suaument als angles rectes) o en passos de 90° amb els botons.
- **Angle exacte** (secció **«Gir»** del panell, sota «Mida»): un **control lliscant** de 0° a 359° (amb marques cada 45°), un **camp** per escriure els graus i **botons d'angles fixos**: 0°, 30°, 45°, 60°, 90°, 120°, 180° i 270° (els de 30° i 60° van bé per encaixar monotesel·les i hexàgons). Els graus es compten en el sentit de les agulles del rellotge. Amb un element, és el seu angle; amb diversos elements o un grup, és l'angle del primer i tots giren el mateix al voltant del centre de la selecció. Mentre arrossegues el control, el dibuix gira en directe i, en deixar-lo anar, queda com un sol pas de l'historial (`Ctrl+Z` el desfà). Les fletxes enganxades segueixen els elements. Els marcs no es poden girar, i en aquest cas la secció no surt.
- **Invertir** horitzontalment o verticalment, respecte al centre de la selecció. Les línies, fletxes, traços de llapis i imatges es reflecteixen; el text es manté llegible.
- Desfer i refer, copiar, retallar, enganxar i duplicar (també Alt + arrossegar).
- **Mida a mà** (secció «Mida» del panell, amb alguna cosa seleccionada): escriu l'**amplada** i l'**alçada** en píxels (al 100 % de zoom) i prem `Retorn` (o surt del camp; `Esc` ho desfà). El botó de la cadena, entre tots dos camps, **manté les proporcions** (i es recorda).
  - Un sol element: es canvia la seva mida pròpia, també si està girat; la cantonada de dalt a l'esquerra no es mou. Al text, canvia la mida de la lletra i sempre manté les proporcions. Als pòsits, l'alçada no pot ser més petita que el text.
  - Línies, fletxes i llapis: s'escalen els punts. Una línia del tot horitzontal no té alçada (el camp queda desactivat), i al revés.
  - Diversos elements o un grup: s'escala el conjunt a partir del requadre de la selecció.
  - Es desfà amb `Ctrl+Z`.
- Ordre de capes i alineació de diversos elements.
- **Barra d'accions de la selecció**: amb **més d'un element** seleccionat (també un grup), les seccions **Capes, Gira i inverteix, Alinea, Distribueix i ajunta, Fusiona i Accions** surten en una barra horitzontal **sota la barra d'eines** (o **a sobre**, si la barra d'eines és a baix) i deixen de sortir al panell, on queden només les opcions d'estil. Cada grup de botons té el seu nom a sobre. Només apareixen els grups que es poden fer servir amb la selecció (per exemple, «Fusiona» només amb dues formes o més). Si no hi cap, es desplaça de costat (al mòbil, lliscant el dit); no tapa el panell d'estil ni el minimapa. Amb un sol element, tot continua al panell. En mode zen i en mode presentació no surt.
- **Distribuir i ajuntar** (secció «Distribueix i ajunta» del panell o del menú contextual; cada grup compta com un sol element):
  - **Distribueix en horitzontal / vertical** (`Alt+Maj+H` / `Alt+Maj+V`, amb 3 elements o més): el primer i l'últim no es mouen i els del mig es col·loquen perquè hi hagi **el mateix espai** entre tots. Si no hi caben, es superposen tots igual.
  - **Ajunta en horitzontal / vertical** (amb 2 elements o més): a partir del primer (el de més a l'esquerra o el de més amunt), cada element es col·loca **tocant l'anterior pel costat**, sense espai. L'altra coordenada no canvia (combina-ho amb «Alinea» per posar-los en filera).
  - **Ajunta per la forma en horitzontal / vertical** (amb 2 elements o més): com «Ajunta», però tenint en compte el **contorn real** de cada element en lloc del seu requadre: cada element s'acosta fins que la seva silueta toca la d'algun dels anteriors, de manera que les formes **encaixen** (hexàgons en bresca, triangles alternats, cercles més junts…). Les formes, els polígons, les formes fusionades i el llapis tancat fan servir el seu contorn; les línies, les fletxes i el llapis obert, el traç; el text, les imatges i els pòsits, el seu rectangle. Si un element no toca cap dels anteriors en aquesta direcció, s'ajunta pel requadre.
  - Les fletxes unides a aquests elements els segueixen. Es desfà amb `Ctrl+Z`.
- **Fusionar formes** (secció «Fusiona» del panell o del menú contextual, amb dues formes o més seleccionades), com a Figma o Illustrator: el resultat és una sola forma nova, amb un únic contorn «a mà», fons i estil propis, que es pot moure, girar, redimensionar, invertir, pintar i tornar a fusionar.
  - **Unió** (`Ctrl+Alt+U`): suma les siluetes.
  - **Resta** (`Ctrl+Alt+S`): a la forma de més avall li treu les que té a sobre.
  - **Intersecció** (`Ctrl+Alt+I`): només la part que tenen en comú totes.
  - **Exclusió** (`Ctrl+Alt+X`): tot menys la part comuna (pot quedar amb forats).
  - Es poden fusionar rectangles (també arrodonits), el·lipses, rombes, formes ja fusionades i traços de llapis tancats, girats o no. Les línies, les fletxes, el text, els pòsits i les imatges no; si n'hi ha a la selecció, es deixen com estaven i un avís ho indica.
  - El resultat agafa l'estil de la forma de més avall i ocupa el seu lloc a les capes; les fletxes que estaven unides a les formes originals passen a apuntar a la nova. Es desfà amb `Ctrl+Z`.
- **Convertir en imatge** (botó de la secció «Accions» o menú contextual): la selecció (amb el contingut, si hi ha marcs) es converteix en una sola imatge PNG a la mateixa posició, que ja no es pot editar per parts. Es pinta amb els colors del tema clar i, en tema fosc, s'adapta igual que la resta d'elements; les ombres hi queden incloses. Es desfà amb `Ctrl+Z`.
- **Llibreria d'elements personalitzats** (botó del llibre, a dalt a la dreta, o `Maj+L`): es desa al navegador a part del dibuix, així que serveix per a **qualsevol pissarra**.
  - **Afegir**: selecciona un o més elements i prem «Afegeix la selecció» (al panell de la llibreria, a «Accions» o al menú contextual). Demana un **nom**; si no n'hi poses cap, en rep un **d'aleatori** (com «Lluna daurada» o «Far valent»). Si el nom ja existeix, s'hi afegeix un número.
  - **Inserir**: clica la miniatura (va al centre de la pantalla) o **arrossega-la** on vulguis. Al mòbil, el panell es tanca després d'inserir.
  - **Cercar** pel nom, i amb el botó «⋯» de cada element: inserir, **reanomenar**, **exportar** aquell element (fitxer `nom.pissarralib`) o treure'l.
  - **Exportar tota la llibreria**: el botó amb la fletxa amunt **pregunta el nom del fitxer** (per defecte `llibreria-pissarra.pissarralib`).
  - **Importar**: el botó amb la fletxa avall, arrossegar el fitxer a la pissarra o «Obre…». Accepta fitxers `.pissarralib` (d'un element o de tota una llibreria) i llibreries de l'Excalidraw (`.excalidrawlib`, importació bàsica). Els elements que ja hi eren no es dupliquen.
  - Les miniatures segueixen el tema clar o fosc. Si la llibreria té moltes imatges i no cap al navegador, avisa perquè l'exportis.
- **Agrupar i desagrupar** elements, també amb grups dins d'altres grups. Un clic selecciona tot el grup, que es mou, gira, inverteix, duplica i esborra com una sola peça. Amb doble clic s'entra dins del grup per treballar amb un element concret (o un subgrup); `Esc` o un clic fora en surten.
- Quadrícula amb ajust automàtic.
- **Color de fons de la pissarra** des del menú («Fons de la pissarra»): el del tema (per defecte), gris, paper, groc, blau, verd o un color personalitzat. Com els altres colors, s'adapta al tema: en tema fosc es converteix en un gris fosc amb un toc del mateix to. Es desa amb el dibuix (al navegador i als fitxers), s'aplica a l'exportació quan s'hi inclou el fons i s'importa dels fitxers `.excalidraw`.
- **Imatge de fons de la pissarra**, al mateix apartat del menú («Imatge de fons…»), amb tres maneres de col·locar-la:
  - **Cobreix:** omple tota la pantalla i no es mou amb el dibuix (com un fons d'escriptori).
  - **Centrada:** la imatge sencera, centrada a la pantalla.
  - **Mosaic:** es repeteix i es mou i s'amplia amb el dibuix (útil per a textures o papers quadriculats).

  Té una opacitat ajustable (10–100 %) perquè el dibuix es llegeixi bé. Per ocupar poc, la imatge es redueix a 2.048 px pel costat més llarg i es desa en JPEG si no té transparència (en PNG si en té). Es desa amb el dibuix (al navegador, als fitxers i a l'enllaç per compartir, si hi inclous les imatges), surt a l'exportació PNG i SVG quan s'hi inclou el fons (amb l'opció «Imatge de fons» es pot exportar sense, només amb el color de fons), i el comptagotes en pot agafar colors. A diferència del color de fons, la imatge no s'adapta al tema: en tema fosc, sobre una imatge clara, pot convenir baixar-ne l'opacitat o passar al tema clar.
- Moure la selecció amb les fletxes del teclat, amb un **pas configurable** des del menú («Pas de les fletxes»): 1, 5, 10, 20 o 50 píxels, o qualsevol valor d'1 a 500. Amb `Maj` es mou 10 vegades el pas, i amb la quadrícula activa, una casella. La preferència es desa al navegador.

**Vista**
- Llenç infinit amb desplaçament i zoom (roda, trackpad, Espai + arrossegar, pessic amb dos dits).
- Ajust del zoom al contingut.

**Fitxers**
- **Desament automàtic** al navegador: el dibuix va al `localStorage` i les **imatges** (les imatges, les imatges de fons dels elements i la de fons de la pissarra) a **IndexedDB**, que té molt més espai. Les imatges que no fa servir el dibuix s'esborren soles. Els dibuixos desats per versions anteriors (amb les imatges dins del `localStorage`) es passen sols a IndexedDB en obrir-los. Si el navegador no deixa fer servir IndexedDB, es desa tot al `localStorage`, com abans.
- **Nova pissarra** (al menú): comença una pissarra buida, sense elements, color ni imatge de fons, sense nom de fitxer i amb la vista al 100 %. Si l'actual té elements (o una imatge de fons), primer avisa de quants n'hi ha i ofereix:
  - **Desa-la primer…**: obre «Desa a…» i, quan has desat el fitxer, comença la nova. Si tanques la finestra sense desar, et quedes a la pissarra actual.
  - **Comença sense desar**: la descarta i comença la nova. No es pot desfer, perquè la nova substitueix l'actual en aquest navegador.
  - **Cancel·la**.
- **Desa a…** (`Ctrl+S`): desar el dibuix en un fitxer JSON propi o crear un **enllaç per compartir**.
  - Abans de desar el fitxer pots **triar-ne el nom** (l'extensió `.json` s'hi afegeix sola). Proposa el nom amb què es va desar o obrir el dibuix (o `pissarra-data-hora` si és nou), seleccionat perquè n'escriguis un altre directament; `Retorn` desa. Els caràcters que no es poden fer servir en noms de fitxer (`\ / : * ? " < > |`) es canvien per un guionet i el diàleg avisa de com quedarà. El nom es recorda (també en recarregar la pàgina), es mostra al títol de la pestanya i s'esborra en netejar el llenç o en obrir un enllaç compartit. On va a parar el fitxer ho decideix el navegador: normalment, la carpeta de baixades.
- Obrir dibuixos desats (`Ctrl+O` o arrossegant el fitxer a la pissarra).
- **Importació bàsica de fitxers `.excalidraw`** (vegeu les limitacions).
- Exportació a **PNG** (escala 1×, 2× o 3×) i **SVG**, amb o sense fons, amb o sense la imatge de fons (si n'hi ha), en tema clar o fosc, i de tot el dibuix o només de la selecció.
- **Exportar un element o un grup com a imatge**: amb un o més elements (o un grup) seleccionats, el botó «Exporta com a imatge» de la secció «Accions» del panell (o `Ctrl+Maj+E`) obre el diàleg d'exportació amb «Només la selecció» marcat; el diàleg indica què s'exporta («l'element», «el grup (3 elements)», «4 elements»). La imatge s'ajusta a la mida de la selecció, amb un petit marge. El fitxer es diu `pissarra-seleccio-…` o, si és un sol text, porta el text al nom (per exemple `pissarra-hola-mon-….png`).
- **Copiar i enganxar entre pissarres** (`Ctrl+C` / `Ctrl+V`, també d'un navegador o ordinador a un altre): el que copies porta el zoom que tenia la pissarra d'origen i, en enganxar-ho en una altra pissarra, s'escala perquè es vegi **de la mateixa mida a la pantalla**, tenint en compte el zoom de la de destinació (per exemple, copiat al 200 % i enganxat al 50 %, es fa 4 vegades més gran). Si no hi cap, es redueix fins que hi cap. Els textos i els pòsits canvien la mida de la lletra en proporció; el gruix del traç es manté. Dins de la mateixa pissarra, enganxar conserva la mida real (com duplicar).
- **Copiar la selecció com a PNG** directament al porta-retalls, sense obrir el diàleg: `Alt+Maj+C` (sense selecció, copia tot el dibuix). Fa servir el tema actual, escala 2× i les opcions de fons de l'última exportació. Alguns navegadors (o pàgines sense HTTPS) no deixen copiar imatges; llavors cal fer servir el diàleg i descarregar el PNG.
- Còpia de la imatge al porta-retalls (si el navegador ho permet).

**Interfície**
- **Tema fosc per defecte** i tema clar. El dibuix s'adapta al tema: els colors es desen en la versió clara i en tema fosc se n'inverteix la lluminositat mantenint el to.
- Adaptada a **PC, tauleta i mòbil**: al mòbil la barra d'eines baixa a la part inferior (a l'abast del polze) i les opcions d'estil s'obren en un panell amb el botó «Estil».
- **Marcs** (`F`): rectangles amb nom que agrupen una part del dibuix, com els *frames* de l'Excalidraw. Amb un clic se'n crea un de 800 × 450 (16:9); arrossegant, de la mida que vulguis. Es seleccionen clicant-ne la vora o el nom (a dins es pot seleccionar i dibuixar com sempre), i en moure'ls **s'enduen tot el que tenen a dins** (els elements que hi tenen el centre). Per canviar-los el nom: doble clic al nom, `Retorn` o «Reanomena el marc» del menú contextual. No es giren ni tenen estil; no surten a les exportacions, però si n'exportes un, s'exporta amb el seu contingut i la mida del marc.
- **Mode presentació** (`Alt+Maj+P`, o «Presentació…» al menú): cada marc és una **diapositiva**. Al diàleg «Presentació» es poden reanomenar, reordenar, buscar al llenç o començar des de qualsevol. Si no hi ha marcs, es presenta tot el dibuix com una sola diapositiva.
  - S'obre a pantalla completa (si el navegador ho permet), sense cap barra, i cada diapositiva ocupa tota la pantalla; el que queda fora del marc no es veu. Entre diapositives, la càmera viatja pel llenç amb una transició suau (sense animació si el sistema té activat «reduir el moviment»).
  - Navegació: `→`, `↓`, espai, `Retorn` o `Av Pàg` per avançar; `←`, `↑`, `Re Pàg` o `Retrocés` per tornar; `Inici` i `Fi`; `F` pantalla completa; `Esc` (o sortir de la pantalla completa) per acabar. Els comandaments per a presentacions (que envien `Av Pàg` / `Re Pàg`) també funcionen. A la pantalla tàctil, llisca el dit a l'esquerra o a la dreta.
  - Moure el ratolí mostra uns controls a baix (anterior, número i nom, següent, pantalla completa, sortir), que s'amaguen sols.
  - **Punter làser**: arrossegant amb el ratolí o el llapis es dibuixa un traç vermell que s'esvaeix en un segon.
  - Durant la presentació no es pot editar res. En sortir, la vista i la selecció tornen a com eren.
- **Mode zen** (`Alt+Z`, o «Mode zen» al menú o al menú contextual): amaga el panell d'estil, el zoom i l'historial, el minimapa i els botons de dalt a la dreta, i deixa només la barra d'eines i el menú. Un botó «Surt del mode zen» a la cantonada permet tornar-hi. Es recorda en recarregar.
- **Minimapa** (`M`, o «Minimapa» al menú): a la cantonada inferior dreta mostra tot el dibuix en petit i, amb un requadre, la part que es veu a la pantalla (la resta queda una mica enfosquida). Un clic hi porta la vista; arrossegant el requadre et mous sense salts; amb la roda fas zoom i amb doble clic es mostra tot el dibuix. Els elements s'hi dibuixen simplificats (formes, línies i franges de text) perquè es reconeguin encara que siguin molt petits. Només apareix quan hi ha alguna cosa dibuixada. Per defecte és visible a l'ordinador i la tauleta i amagat al mòbil (allà, si l'actives, surt a sobre del botó «Estil»); la preferència es desa al navegador.
- **Posició de la barra d'eines**: al menú, «Barra d'eines» → **A dalt** o **A baix**. Per defecte és a dalt a l'ordinador i la tauleta, i a baix al mòbil; quan en tries una, s'aplica a totes les mides de pantalla i queda desada al navegador. A l'ordinador, a baix es col·loca al centre, al costat del zoom; si la finestra és estreta, el zoom i el desfés pugen a sobre de la barra perquè no se superposin.
- **Menú contextual** amb el **botó dret** del ratolí (o un **toc llarg** a la pantalla tàctil, o `Maj+F10` / tecla de menú amb el teclat):
  - **Sobre un element o un grup** (el selecciona si no ho estava; si hi ha una selecció de diversos elements i es fa clic dret dins el seu requadre, actua sobre tota la selecció): retalla, copia, enganxa, copia com a PNG, exporta a PNG o a SVG, agrupa o desagrupa (segons el cas), capes (envia al fons, enrere, endavant, porta al davant), alinea, distribueix i ajunta (amb dues unitats o més; distribuir, amb tres), inverteix horitzontalment o verticalment, ajusta la vista a la selecció, duplica i elimina.
  - **En un lloc buit**: enganxa (al punt on s'ha obert el menú), selecciona-ho tot, ajusta a la pantalla, desfés, refés, copia el dibuix com a PNG, exporta la imatge i quadrícula.
  - L'exportació des del menú descarrega el fitxer directament, amb el tema actual, l'escala i les opcions de fons de l'última exportació. Es pot recórrer amb les fletxes i es tanca amb `Esc`.
- Interfície en català, amb finestra d'ajuda i dreceres de teclat.
- **Guia d'ús** (`ajuda/index.html`): un lloc a part que explica pas a pas tot el que es pot fer. S'obre en una **pestanya nova** amb el botó «Guia completa» de la finestra «Ajuda i dreceres» (`?`). Té:
  - un **índex** fix al costat (a la tauleta i al mòbil, un calaix que s'obre amb el botó de dalt a l'esquerra) que marca l'apartat on ets;
  - un **cercador** (`/` per anar-hi) que filtra els apartats i ressalta les paraules, sense tenir en compte els accents; a la taula de dreceres filtra fila per fila;
  - un esquema numerat de la pantalla, la llista de totes les eines amb la seva icona i tecla, i la taula completa de **dreceres**, que es pot veure amb les tecles de Windows/Linux o de Mac (`⌘`, `⌥`, `⇧`; es detecta sol i es recorda);
  - la **versió** i el **registre de canvis** (els llegeix de `js/version.js`, així que sempre coincideixen amb la pissarra) i preguntes freqüents.
  
  Segueix el tema de la pissarra (clar o fosc, si està desat en aquest navegador; si no, fosc), i el botó del sol / la lluna el canvia només per a la guia. Els dibuixos de la portada es fan amb el mateix generador de traços «a mà» (`js/sketch.js`). Funciona també obrint-la des de `file://`.

---

## Com s'utilitza

### Opció 1: obrir directament
Fes doble clic a `index.html`. Funciona des del sistema de fitxers (`file://`), sense servidor.

### Opció 2: amb un servidor local
És recomanable si vols provar-la des d'un altre dispositiu de la mateixa xarxa (per exemple, el mòbil o la tauleta):

```bash
# Amb Python 3
python3 -m http.server 8000

# o bé amb Node.js
npx serve .
```

I obre `http://localhost:8000` (o `http://IP-DEL-TEU-ORDINADOR:8000` des d'un altre dispositiu).

### Publicar-la
Com que són fitxers estàtics, es pot publicar tal qual a GitHub Pages, Netlify, Cloudflare Pages o qualsevol servidor web. Cal publicar-la si vols compartir dibuixos amb enllaços amb altres persones o dispositius (vegeu l'apartat següent).

Té favicon (un quadre lila amb un gargot i un pòsit) i un `manifest.webmanifest`, de manera que, publicada, es pot afegir a la pantalla d'inici del mòbil o la tauleta i s'obre com una aplicació, amb la seva icona. No funciona sense connexió (no té *service worker*), tot i que el dibuix sempre queda desat al navegador.

---

## Compartir amb un enllaç

A **Desa a… → Enllaç per compartir → Crea l'enllaç** s'obté un enllaç que conté tot el dibuix. Qui l'obri el veurà al seu navegador i en tindrà una còpia per editar (els canvis no se sincronitzen entre persones).

**Com funciona.** No hi ha cap servidor: el dibuix es converteix a JSON, es comprimeix (`CompressionStream`, format *deflate*), es codifica en base64url i s'afegeix a l'adreça després de `#dibuix=`. El fragment de l'adreça (la part després de `#`) no s'envia mai al servidor web, de manera que el dibuix només viatja dins de l'enllaç.

**En obrir un enllaç:**
- Si el navegador no té cap dibuix, s'obre directament.
- Si ja n'hi ha un, es demana confirmació abans de substituir-lo. Es pot desfer amb `Ctrl+Z`.
- Un cop obert, el `#dibuix=…` s'esborra de la barra d'adreces i el dibuix queda desat al navegador com qualsevol altre.

**Coses a tenir en compte:**
- **L'enllaç apunta a l'adreça on tens la pissarra.** Si l'obres com a fitxer local (`file://…`), l'enllaç només funcionarà en aquest ordinador; el diàleg t'ho avisa. Per compartir-lo amb altres persones, publica la pissarra en un servidor web.
- **Llargada.** Un dibuix normal ocupa uns pocs centenars o milers de caràcters. Si l'enllaç passa de 8.000 caràcters, el diàleg avisa que algunes aplicacions de missatgeria el podrien tallar. El límit dur és d'uns 2 milions de caràcters.
- **Imatges.** Ocupen molt d'espai. Si el dibuix en té, es pot triar si s'inclouen («Inclou les imatges»; ve marcat si en total són petites). Si no s'hi inclouen, a l'altre navegador es veuran com a requadres buits.
- **Privadesa.** El dibuix no està xifrat: qualsevol persona que tingui l'enllaç el pot veure.
- Al mòbil hi ha també el botó **Comparteix…**, que obre el menú de compartir del sistema.

---

## Dreceres de teclat

| Acció | Drecera |
|---|---|
| Selecció | `V` o `1` |
| Mà (desplaçar) | `H` |
| Rectangle | `R` o `2` |
| Rombe | `D` o `3` |
| Polígon | `K` |
| Monotesel·la aperiòdica (barret, tortuga o espectre) | `J` |
| El·lipse | `O` o `4` |
| Fletxa | `A` o `5` |
| Línia | `L` o `6` |
| Llapis | `P` o `7` |
| Text | `T` o `8` (o doble clic al llenç) |
| Pòsit | `N` |
| Imatge | `9` |
| Goma | `E` o `0` |
| Pot de pintura | `B` (amb `Alt`+clic agafa un color) |
| Comptagotes | `I` |
| Mantenir l'eina activa | `Q` |
| Desfer / Refer | `Ctrl+Z` / `Ctrl+Maj+Z` o `Ctrl+Y` |
| Copiar / Retallar / Enganxar | `Ctrl+C` / `Ctrl+X` / `Ctrl+V` |
| Duplicar | `Ctrl+D` o `Alt` + arrossegar |
| Seleccionar-ho tot | `Ctrl+A` |
| Eliminar | `Supr` o `Retrocés` |
| Moure la selecció | Fletxes (el pas es tria al menú, «Pas de les fletxes») / `Maj` + fletxes: 10 vegades el pas |
| Portar endavant / enrere | `Ctrl+]` / `Ctrl+[` (amb `Maj`: al davant / al fons) |
| Girar | Arrossegar la nansa rodona (amb `Maj`: passos de 15°) |
| Girar 90° a la dreta / a l'esquerra | `Maj+R` / `Alt+Maj+R` |
| Invertir horitzontalment / verticalment | `Maj+H` / `Maj+V` |
| Agrupar / Desagrupar | `Ctrl+G` / `Ctrl+Maj+G` |
| Editar dins d'un grup | Doble clic sobre el grup (`Esc` per sortir-ne) |
| Editar el text seleccionat | `Retorn` |
| Retallar la imatge seleccionada (acabar: `Retorn` o `Esc`) | `Retorn` o doble clic |
| Confirmar el text | `Esc` o `Ctrl+Retorn` |
| Proporcions fixes / angles de 15° | Mantenir `Maj` mentre es dibuixa |
| Zoom | `Ctrl` + roda, `Ctrl` + `+` / `−`, `Ctrl+0` (100 %) |
| Ajustar a la pantalla | `Maj+1` |
| Quadrícula | `G` |
| Tema clar / fosc | `Alt+Maj+D` |
| Obrir / Desa a… (fitxer o enllaç) | `Ctrl+O` / `Ctrl+S` |
| Exportar imatge | `Ctrl+Maj+E` |
| Copiar la selecció (o tot) com a PNG | `Alt+Maj+C` |
| Menú contextual | Clic dret · `Maj+F10` · tecla de menú |
| Afegir o editar un enllaç | `Ctrl+K` |
| Bloquejar la selecció (sense selecció: desbloquejar-ho tot) | `Ctrl+Maj+L` |
| Mostrar o amagar el minimapa | `M` |
| Obrir o tancar la llibreria | `Maj+L` |
| Marc (diapositiva) | `F` |
| Mode zen | `Alt+Z` |
| Distribuir en horitzontal / vertical | `Alt+Maj+H` / `Alt+Maj+V` |
| Presentació | `Alt+Maj+P` (dins: `→` / `←`, `Esc` per sortir) |
| Ajuda | `?` |

A macOS, `Ctrl` és `Cmd`.

### Pantalles tàctils
- **Un dit**: dibuixar o seleccionar, segons l'eina.
- **Dos dits**: zoom i desplaçament.
- **Doble toc**: escriure un text (o editar-ne un d'existent).
- **Toc llarg** (amb l'eina de selecció o la mà): obre el menú contextual de l'element tocat o del llenç.
- **Botó «Estil»** (mòbil): obre les opcions de color, gruix, etc.

### Línies i fletxes corbes
Selecciona una línia o fletxa: apareixen nanses als extrems i un punt al mig de cada tram. Arrossega el punt del mig per afegir-hi un vèrtex i corbar-la. Fes doble clic sobre un vèrtex per eliminar-lo.

### Fletxes en angle recte (que esquiven els elements)
A la secció **«Traçat»** del panell (amb l'eina Fletxa o Línia, o amb fletxes seleccionades) tries entre **Recte** (com sempre: una recta, que pots corbar afegint-hi punts) i **En angle**: la fletxa fa només **trams horitzontals i verticals** i **esquiva els altres elements** del camí, com les «fletxes en colze» dels diagrames.

- El camí **es calcula sol** (amb una cerca A* sobre una graella feta amb les vores dels elements, que busca el camí curt amb menys girs), deixant un marge de 24 px al voltant dels elements.
- Si està enganxada, la fletxa **surt i arriba perpendicular** a la vora: pel costat que mira cap a l'altre extrem o, si l'has deixada prop d'un costat concret, per aquell costat.
- Quan mous o canvies la mida dels elements enganxats, **el camí es torna a calcular**. Si un altre element es mou a sobre del camí, la fletxa no canvia fins que la tornes a tocar o mous algun dels seus elements.
- Només es poden arrossegar els **dos extrems** (no hi ha punts intermedis per editar). Si la gires o l'inclines, torna a quedar en angle recte.
- Canviar de «Recte» a «En angle» (i al revés) es pot fer amb la fletxa seleccionada i es desfà amb `Ctrl+Z`. L'opció es recorda per a les fletxes noves.
- En importar un fitxer de l'Excalidraw, les seves fletxes en colze (`elbowed`) es converteixen en fletxes en angle.

### Fletxes i línies enganxades als elements
Les fletxes i les línies es poden **enganxar** a rectangles, rombes, el·lipses, textos i imatges, de manera que **segueixen l'element** quan el mous, el redimensiones o el gires. Així es poden fer diagrames encadenats (A → B → C → D…): cada element pot tenir tantes fletxes enganxades com calgui.

- **Enganxar:** comença o acaba la fletxa a sobre d'un element (o molt a prop de la vora). Mentre dibuixes, l'element on s'enganxarà es ressalta, i la punta es col·loca a la vora, amb una petita separació. Si la deixes a prop del centre de l'element, la fletxa hi apunta; si no, apunta cap al punt on l'has deixada.
- **Fletxes ja dibuixades:** selecciona-la i arrossega un extrem sobre un element per enganxar-l'hi, o fora de l'element per desenganxar-lo. Els extrems enganxats es veuen plens.
- **Sense enganxar:** mantén premut `Ctrl` (`Cmd` al Mac) mentre dibuixes o arrossegues l'extrem.
- **Moure la fletxa sola** (sense l'element on està enganxada) la desenganxa d'aquell element. Si selecciones i mous els elements i les fletxes alhora, es mantenen enganxades.
- **Duplicar o copiar i enganxar** un conjunt d'elements i fletxes manté les unions entre les còpies.
- **Esborrar un element** deixa les fletxes on són, desenganxades.
- Una fletxa amb punts intermedis només recol·loca els extrems; els punts del mig es queden on són.

---

## Versions

- El número de versió (`major.menor.correcció`, [versionat semàntic](https://semver.org/lang/ca/)) es veu a l'**Ajuda** (`?`), al costat del títol, i al final del **menú**, amb un enllaç a les **novetats**. A l'Ajuda, «Novetats i versions anteriors» mostra el registre de canvis complet.
- La guia d'ús (`ajuda/`) també mostra la versió i el registre de canvis complet.
- La versió i el registre de canvis són a `js/version.js`; el mateix contingut és a [`CHANGELOG.md`](CHANGELOG.md).
- Els fitxers desats, els enllaços per compartir i el que es copia al porta-retalls porten la versió amb què s'han fet (camp `app`). Si obres o enganxes alguna cosa feta amb una versió **més nova**, la pissarra t'avisa que l'actualitzis i et diu quants elements no ha pogut carregar (els tipus que encara no coneix es descarten). El que ve de versions més antigues s'obre sense avís.
- Quan la pissarra s'actualitza, la primera vegada que l'obres apareix un avís amb la versió nova.

## Estructura del projecte

```
pissarra/
├── index.html        Estructura de la pàgina, icones (SVG en línia) i diàlegs
├── ajuda/
│   ├── index.html    Guia d'ús (s'obre des d'«Ajuda i dreceres»)
│   ├── ajuda.css     Estils de la guia (mateixos colors i temes)
│   └── ajuda.js      Tema, índex, cercador, tecles de Mac i registre de canvis
├── CHANGELOG.md      Registre de canvis de cada versió
├── favicon.ico       Icona per als navegadors antics (16, 32 i 48 px)
├── manifest.webmanifest  Nom, colors i icones per afegir-la a la pantalla d'inici
├── icon/
│   ├── favicon.svg           Icona principal (vectorial)
│   ├── favicon-32.png        Icona PNG de 32 px
│   ├── apple-touch-icon.png  Icona per a iOS (180 px)
│   ├── icon-192.png, icon-512.png  Icones de l'aplicació
│   ├── icon-maskable-512.png       Versió «maskable» per a Android
│   └── maskable.svg          Original de la versió «maskable»
├── css/
│   └── styles.css    Estils, temes clar i fosc, disseny adaptable
├── js/
│   ├── monotile.js   Monotesel·les aperiòdiques (barret, tortuga, espectre) i generació de mosaics
│   ├── elbow.js      Camins de les fletxes en angle recte (cerca A* que esquiva els elements)
│   ├── lib/
│   │   ├── polygon-clipping.min.js      Operacions entre polígons (unió, resta…), v0.15.7
│   │   └── polygon-clipping.LICENSE.md  La seva llicència (MIT)
│   ├── version.js    Número de versió i registre de canvis (per a l'Ajuda)
│   ├── sketch.js     Generador de traços "a mà" (retorna camins SVG)
│   ├── renderer.js   Pintat al canvas, colors segons el tema, exportació PNG/SVG
│   └── app.js        Eines, selecció, historial, teclat, fitxers i interfície
└── README.md
```

Els scripts són clàssics (no mòduls ES) perquè la pàgina funcioni també obrint-la des de `file://`. Cada fitxer exposa un únic objecte global: `PissarraSketch`, `PissarraRender` i, per depurar des de la consola, `Pissarra`.

### Com funciona per dins
- Cada element es desa com un objecte senzill (`type`, `x`, `y`, `w`, `h`, `points`, colors, etc.).
- `sketch.js` converteix la geometria en camins SVG amb un petit soroll determinista (llavor per element). El mateix camí es pinta al canvas amb `Path2D` i s'escriu tal qual a l'exportació SVG, així el PNG i l'SVG coincideixen amb el que es veu a la pantalla.
- Els camins es guarden en memòria cau i només es recalculen quan l'element canvia de forma o d'estil (no quan es mou).
- L'historial guarda instantànies dels elements; les imatges es guarden a part per no inflar-lo.
- Les formes, els textos i les imatges tenen un camp `angle` (en radians) i giren al voltant del seu centre; les imatges també tenen `flipX` i `flipY`. Les línies, les fletxes i el llapis no guarden angle: quan es giren o s'inverteixen, es transformen directament els seus punts.
- Cada element té un camp `groupIds` amb els identificadors dels grups als quals pertany, del més intern al més extern (el mateix criteri que l'Excalidraw). Els grups que es queden amb menys de dos elements s'eliminen automàticament.
- Les fletxes i línies poden tenir `startBinding` i `endBinding`, de la forma `{ id, fx, fy }`: l'element on estan enganxades i un punt de focus relatiu a la seva caixa (de 0 a 1). Cada vegada que l'element canvia, l'extrem es recalcula com el punt on la recta que va del punt veí cap al focus talla la vora de l'element (rectangle, rombe o el·lipse, també girats), menys una separació de 5 px.

---

## Format dels fitxers

Els dibuixos es desen en JSON:

```json
{
  "type": "pissarra",
  "version": 1,
  "elements": [
    { "id": "…", "type": "rectangle", "x": 100, "y": 80, "w": 200, "h": 120,
      "stroke": "#1e1e1e", "fill": "#a5d8ff", "fillStyle": "hachure",
      "strokeWidth": 2, "strokeStyle": "solid", "roughness": 1,
      "opacity": 100, "roundness": "round", "seed": 12345, "version": 3 }
  ],
  "files": { "img_…": "data:image/png;base64,…" }
}
```

Tipus d'element: `rectangle`, `ellipse`, `diamond`, `polygon` (amb `sides`, de 3 a 24; si és una monotesel·la, `"tile": "hat" | "turtle" | "spectre"` i, si està reflectida, `"tfx": true` i/o `"tfy": true`), amb `sideStrokes` opcional als polígons, rombes i rectangles (un color, `transparent` o `null` per costat), `line`, `arrow` (amb `arrowType`: `"straight"` o `"elbow"`, en angle recte), `freedraw`, `text`, `note` (pòsit), `image` (amb `themed: true` si ve de «Converteix en imatge» i, si està retallada, `crop: { x, y, w, h }` en fraccions de la imatge original), `path` (forma fusionada: `polys` és una llista de polígons amb forats, en coordenades 0–1 de la caixa de l'element) i `frame` (marc, amb `name`; l'ordre de les diapositives és l'ordre dels marcs a la llista). Qualsevol element pot tenir `"shadow": 1` (ombra suau) o `2` (marcada) , `"link": "https://…"` (enllaç) i `"locked": true` (bloquejat); si no en té, no porta el camp. Les formes, les formes fusionades i el llapis poden tenir `"fillImage": { "fileId": "…", "fit": "cover" | "contain" | "stretch" | "tile", "scale": 100 }`; la imatge és a `files`, com les de les imatges.

---

## Compatibilitat

Navegadors actuals: Chrome, Edge, Firefox i Safari (també a iOS i Android). Fa servir Pointer Events, `Path2D`, `<dialog>`, `localStorage` i IndexedDB.

---

## Dependències opcionals

L'única cosa externa és la lletra **Caveat** de Google Fonts, per al text "a mà". Si no hi ha connexió, la pàgina continua funcionant amb una lletra cursiva del sistema. Si vols que sigui 100 % fora de línia:

1. Descarrega Caveat (té llicència SIL Open Font License) i desa-la, per exemple, a `fonts/Caveat.woff2`.
2. Treu les tres línies de Google Fonts de l'`<head>` d'`index.html`.
3. Afegeix al principi de `css/styles.css`:

```css
@font-face {
  font-family: "Caveat";
  src: url("../fonts/Caveat.woff2") format("woff2");
  font-weight: 400 700;
  font-display: swap;
}
```

---

## Limitacions conegudes

- En una selecció de diversos elements on n'hi ha algun de girat, el canvi de mida sempre manté les proporcions (si no, els elements girats es deformarien).
- Les fletxes rectes enganxades fan el camí recte des del punt veí fins a l'element; per esquivar elements, fes servir el traçat «En angle». Les fletxes en angle només es tornen a calcular quan canvien els seus extrems o els elements on estan enganxades.
- El text no s'ajusta automàticament dins d'una forma: el doble clic sobre una forma crea un text centrat, però és un element independent.
- No hi ha col·laboració en temps real: l'enllaç per compartir envia una còpia del dibuix, no una sessió compartida.
- La importació d'Excalidraw és bàsica: es conserven el gir, els grups, les imatges invertides i les fletxes enganxades (que apunten al centre de l'element), però s'ignoren els textos lligats a formes i els marcs.
- «Enganxa» des del menú contextual necessita permís per llegir el porta-retalls. Si el navegador no el dona (o a la vista prèvia dins de Claude), enganxa l'última cosa copiada o retallada a la mateixa pissarra; per enganxar contingut d'altres aplicacions, cal `Ctrl+V`.
- El desament automàtic depèn de l'espai del navegador. Les imatges van a IndexedDB (amb molt d'espai), però la **llibreria** encara es desa al `localStorage` (uns 5 MB): si hi poses moltes imatges grans, pot no caber-hi, i l'aplicació avisa. Com a còpia de seguretat, el millor sempre és desar el dibuix a un fitxer.

---

## Personalització ràpida

- **Colors de la interfície**: variables CSS a l'inici de `css/styles.css` (`:root[data-theme="dark"]` i `:root[data-theme="light"]`).
- **Color del llenç i de la selecció**: objecte `THEMES` a `js/renderer.js`.
- **Paleta de colors**: botons `.swatch` dins el panell de propietats d'`index.html`.
- **Mides de text**: botons del grup `data-key="fontSize"` d'`index.html`.
- **Tema inicial**: valor `theme: 'dark'` a l'objecte `S` de `js/app.js`.
