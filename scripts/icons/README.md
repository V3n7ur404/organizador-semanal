# Ícones do app

Glifo `list-checks` (Lucide) em branco sobre `#A8406A` (`--acento`). Sem texto e com fundo sólido, nos tamanhos 180, 192, 512 e `maskable` 512 (glifo dentro da zona segura de 80%). É o padrão do plano da fase 6; Confirme ou troque depois de ver o ícone na tela inicial do iPhone.
Para regenerar os PNGs de `public/icons/`, na raiz do projeto, com `rsvg-convert`:

```sh
rsvg-convert -w 180 -h 180 scripts/icons/any.svg -o public/icons/apple-touch-icon.png
rsvg-convert -w 192 -h 192 scripts/icons/any.svg -o public/icons/icon-192.png
rsvg-convert -w 512 -h 512 scripts/icons/any.svg -o public/icons/icon-512.png
rsvg-convert -w 512 -h 512 scripts/icons/maskable.svg -o public/icons/icon-maskable-512.png
```
