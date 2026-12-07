/* Versió de Pissarra i registre de canvis (es genera juntament amb CHANGELOG.md). */
window.PissarraVersion = {
  "version": "1.39.1",
  "changes": [
    {
      "v": "1.39.1",
      "items": [
        "Correcció: les imatges (sobretot les de fons dels elements, que poden ser grans) es perdien entre sessions quan no cabien a l'espai de 5 MB del navegador. Ara les imatges es desen a IndexedDB, amb molt més espai, i els dibuixos antics s'hi passen sols."
      ]
    },
    {
      "v": "1.39.0",
      "items": [
        "Fletxes i línies en angle recte (secció «Traçat»): només trams horitzontals i verticals, esquiven els altres elements i es tornen a calcular quan es mouen els elements on estan enganxades."
      ]
    },
    {
      "v": "1.38.0",
      "items": [
        "Traç a mà exacte: a més dels tres botons, un camp per escriure'n el valor (de 0 a 10). Retorn als camps de gruix i de traç a mà confirma i torna el teclat a la pissarra."
      ]
    },
    {
      "v": "1.37.0",
      "items": [
        "Gruix del traç exacte: a més dels tres botons, un camp per escriure'l en píxels (de 0,5 a 100)."
      ]
    },
    {
      "v": "1.36.0",
      "items": [
        "Mosaic de qualsevol element o selecció: files × columnes, espai entre peces i disposició en graella, maó o encaixada (triangles, hexàgons, rombes i cercles), amb vista prèvia."
      ]
    },
    {
      "v": "1.35.0",
      "items": [
        "Retallar imatges per qualsevol costat (doble clic, Retorn, «Accions» o menú contextual), amb nanses a cantonades i costats, sense perdre la imatge original. Els altres elements es poden retallar convertint-los abans en imatge."
      ]
    },
    {
      "v": "1.34.0",
      "items": [
        "Imatge de fons als elements: formes, polígons, formes fusionades i llapis tancat es poden omplir amb una imatge, retallada amb la forma, amb els ajustos Cobreix, Ajusta, Estira i Mosaic."
      ]
    },
    {
      "v": "1.33.0",
      "items": [
        "Secció «Gir» al panell: angle exacte amb un control lliscant (0°–359°), un camp per escriure els graus i botons d'angles fixos (0°, 30°, 45°, 60°, 90°, 120°, 180° i 270°)."
      ]
    },
    {
      "v": "1.32.0",
      "items": [
        "Monotesel·les aperiòdiques, les «rajoles einstein» (eina J): barret, tortuga i espectre, que es poden reflectir, acolorir i fusionar com qualsevol forma.",
        "«Crea un mosaic…»: insereix un fragment d'enrajolat aperiòdic de 30, 100 o 300 barrets o espectres, amb vista prèvia i colors per tipus de peça."
      ]
    },
    {
      "v": "1.31.0",
      "items": [
        "Bloquejar elements (Ctrl+Maj+L, «Accions» o menú contextual): queden fixos i no es poden seleccionar, moure, esborrar ni pintar. Es desbloquegen amb clic dret (o toc llarg) a sobre, o tots alhora des del menú contextual del llenç."
      ]
    },
    {
      "v": "1.30.0",
      "items": [
        "Guia d'ús completa a la carpeta ajuda/: explica totes les eines i funcions, amb cercador, índex, totes les dreceres (amb les tecles de Windows/Linux o de Mac), versions i preguntes freqüents. S'obre en una pestanya nova des d'«Ajuda i dreceres» i segueix el tema clar o fosc de la pissarra."
      ]
    },
    {
      "v": "1.29.0",
      "items": [
        "Llibreria d'elements personalitzats (Maj+L): afegir-hi la selecció amb un nom (o un d'aleatori), inserir amb un clic o arrossegant, cercar, reanomenar, exportar un element o tota la llibreria (demanant el nom del fitxer) i importar fitxers .pissarralib i .excalidrawlib.",
        "Clicar el llenç treu el focus dels camps de text del panell, perquè les dreceres de teclat tornin a funcionar."
      ]
    },
    {
      "v": "1.28.0",
      "items": [
        "Barra d'accions de la selecció: amb més d'un element seleccionat, capes, gira i inverteix, alinea, distribueix i ajunta, fusiona i accions surten en una barra sota la barra d'eines (o a sobre, si és a baix)."
      ]
    },
    {
      "v": "1.27.0",
      "items": [
        "Secció «Mida» al panell: amplada i alçada dels elements escrites a mà, amb opció per mantenir les proporcions."
      ]
    },
    {
      "v": "1.26.0",
      "items": [
        "«Nova pissarra» al menú: si la pissarra actual té elements, avisa i deixa desar-la abans de començar-ne una de nova."
      ]
    },
    {
      "v": "1.25.0",
      "items": [
        "Colors per costat a les figures geomètriques (polígons, rombes i rectangles de cantonades rectes): cada costat pot tenir el seu color o no tenir línia, des de la secció «Costats» del panell."
      ]
    },
    {
      "v": "1.24.0",
      "items": [
        "Ajuntar per la forma (horitzontal i vertical): cada element s'acosta fins que el seu contorn real toca el dels altres, de manera que les formes encaixen (per exemple, hexàgons en bresca)."
      ]
    },
    {
      "v": "1.23.0",
      "items": [
        "Distribuir els elements seleccionats en horitzontal o en vertical, amb el mateix espai entre ells (Alt+Maj+H / Alt+Maj+V).",
        "Ajuntar els elements seleccionats en horitzontal o en vertical: un al costat de l'altre, tocant-se."
      ]
    },
    {
      "v": "1.22.0",
      "items": [
        "Control de versions: número de versió a l'Ajuda i al menú, llista de novetats i aquest registre de canvis.",
        "Els fitxers, els enllaços per compartir i el que es copia porten la versió; si obres o enganxes alguna cosa feta amb una versió més nova, t'avisa.",
        "Quan la pissarra s'actualitza, un avís t'ho diu en obrir-la."
      ]
    },
    {
      "v": "1.21.1",
      "items": [
        "En enganxar en una altra pissarra (també d'un altre navegador), el contingut s'escala segons el zoom d'origen i el de destinació, i es veu de la mateixa mida a la pantalla."
      ]
    },
    {
      "v": "1.21.0",
      "items": [
        "Eina Polígon (K): polígons regulars de 3 a 24 cares, per defecte un pentàgon."
      ]
    },
    {
      "v": "1.20.0",
      "items": [
        "Fusionar formes: unió, resta, intersecció i exclusió.",
        "Convertir la selecció en una imatge."
      ]
    },
    {
      "v": "1.19.0",
      "items": [
        "El llapis pot tenir fons quan el traç es tanca o es creua."
      ]
    },
    {
      "v": "1.18.0",
      "items": [
        "Marcs (F) com a diapositives, mode presentació amb punter làser i mode zen (Alt+Z)."
      ]
    },
    {
      "v": "1.17.0",
      "items": [
        "Minimapa (M)."
      ]
    },
    {
      "v": "1.16.0",
      "items": [
        "Enllaços als elements (Ctrl+K).",
        "Barra d'eines a dalt o a baix."
      ]
    },
    {
      "v": "1.15.0",
      "items": [
        "Triar el nom del fitxer en desar.",
        "Favicon i icones de l'aplicació."
      ]
    },
    {
      "v": "1.14.0",
      "items": [
        "Pòsits (N).",
        "Ombres per als elements."
      ]
    },
    {
      "v": "1.13.0",
      "items": [
        "Menú contextual amb el botó dret o un toc llarg."
      ]
    },
    {
      "v": "1.12.0",
      "items": [
        "Exportar un element o un grup com a imatge i copiar-lo com a PNG (Alt+Maj+C)."
      ]
    },
    {
      "v": "1.11.0",
      "items": [
        "Opció per incloure o no la imatge de fons en exportar."
      ]
    },
    {
      "v": "1.10.0",
      "items": [
        "Fletxes i línies unides als elements, que els segueixen quan es mouen."
      ]
    },
    {
      "v": "1.9.0",
      "items": [
        "Imatge de fons del llenç."
      ]
    },
    {
      "v": "1.8.0",
      "items": [
        "Pot de pintura (B) i comptagotes (I)."
      ]
    },
    {
      "v": "1.7.0",
      "items": [
        "Selector de colors propi."
      ]
    },
    {
      "v": "1.6.0",
      "items": [
        "Enllaç per compartir el dibuix; el menú passa a dir-se «Desa a…»."
      ]
    },
    {
      "v": "1.5.0",
      "items": [
        "Color de fons de la pissarra."
      ]
    },
    {
      "v": "1.4.0",
      "items": [
        "Pas configurable de les fletxes del teclat."
      ]
    },
    {
      "v": "1.3.0",
      "items": [
        "Traç transparent per a les formes."
      ]
    },
    {
      "v": "1.2.0",
      "items": [
        "Agrupar i desagrupar."
      ]
    },
    {
      "v": "1.1.0",
      "items": [
        "Girar i invertir els elements."
      ]
    },
    {
      "v": "1.0.0",
      "items": [
        "Primera versió: pissarra a mà alçada amb formes, línies, fletxes, llapis, text i imatges; temes fosc i clar; ordinador, tauleta i mòbil."
      ]
    }
  ]
};
