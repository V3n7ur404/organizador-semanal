import { describe, expect, it } from 'vitest'
import { DEFAULT_PUSH_PAYLOAD, buildNotification, parsePushPayload } from './push-payload'

describe('buildNotification', () => {
  it.each([undefined, '', 'não é json', '{"title":'])(
    'push vazio ou inválido (%j) ainda gera a notificação padrão',
    (texto) => {
      const { title, options } = buildNotification(texto)
      expect(title).toBe('Organizador Semanal')
      expect(options.body).toBe('')
      expect(options.data).toBe('/')
    },
  )

  it('payload válido leva título, corpo, tag e url em data', () => {
    const { title, options } = buildNotification(
      JSON.stringify({ title: 'Lembrete', body: 'Consulta', url: '/dia/2026-11-10', tag: 't1' }),
    )
    expect(title).toBe('Lembrete')
    expect(options).toMatchObject({ body: 'Consulta', tag: 't1', data: '/dia/2026-11-10' })
  })

  it('url externa no payload vira / em data', () => {
    expect(buildNotification(JSON.stringify({ url: 'https://evil.example' })).options.data).toBe('/')
  })
})

describe('parsePushPayload', () => {
  it('aceita JSON válido em texto', () => {
    const texto = JSON.stringify({
      title: 'Lembrete',
      body: 'Consulta às 14:00',
      url: '/dia/2026-11-10',
      tag: 'tarefa-1',
    })
    expect(parsePushPayload(texto)).toEqual({
      title: 'Lembrete',
      body: 'Consulta às 14:00',
      url: '/dia/2026-11-10',
      tag: 'tarefa-1',
    })
  })

  it('aceita objeto já decodificado', () => {
    expect(parsePushPayload({ title: 'A', body: 'B', url: '/' })).toEqual({
      title: 'A',
      body: 'B',
      url: '/',
    })
  })

  it('JSON quebrado vira o aviso padrão', () => {
    expect(parsePushPayload('{"title": "sem fim')).toEqual(DEFAULT_PUSH_PAYLOAD)
  })

  it.each([null, undefined, '', 42, true, [], '[]', 'null', '"texto"'])(
    'entrada inválida %j vira o aviso padrão',
    (entrada) => {
      expect(parsePushPayload(entrada)).toEqual(DEFAULT_PUSH_PAYLOAD)
    },
  )

  it('campo faltando recebe o valor padrão', () => {
    expect(parsePushPayload({ body: 'só o corpo' })).toEqual({
      title: 'Organizador Semanal',
      body: 'só o corpo',
      url: '/',
    })
    expect(parsePushPayload({ title: 'só o título' })).toEqual({
      title: 'só o título',
      body: '',
      url: '/',
    })
  })

  it('campo com tipo errado recebe o valor padrão e tag inválida some', () => {
    expect(parsePushPayload({ title: 7, body: {}, url: 3, tag: 9 })).toEqual(
      DEFAULT_PUSH_PAYLOAD,
    )
  })

  it('título vazio cai no padrão', () => {
    expect(parsePushPayload({ title: '   ', body: 'x', url: '/' }).title).toBe(
      'Organizador Semanal',
    )
  })

  it('mantém caminho com consulta e fragmento', () => {
    expect(parsePushPayload({ url: '/dia/2026-11-10?x=1#topo' }).url).toBe(
      '/dia/2026-11-10?x=1#topo',
    )
  })

  it.each([
    ['URL absoluta externa', 'https://evil.example/phish'],
    ['URL absoluta http', 'http://evil.example'],
    ['protocolo relativo', '//evil.example/x'],
    ['barra invertida', '/\\evil.example'],
    ['barra invertida dupla', '\\\\evil.example'],
    ['javascript:', 'javascript:alert(1)'],
    ['JavaScript: em caixa mista', 'JaVaScRiPt:alert(1)'],
    ['data:', 'data:text/html,<script>1</script>'],
    ['sem barra inicial', 'dia/2026-11-10'],
    ['barra com tabulação', '/\t/evil.example'],
    ['barra com quebra de linha', '/\n/evil.example'],
    ['vazia', ''],
  ])('%s vira /', (_nome, url) => {
    expect(parsePushPayload({ title: 'A', body: 'B', url }).url).toBe('/')
  })
})
