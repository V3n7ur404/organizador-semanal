export type WindowClientLike = {
  navigate(url: string): Promise<WindowClientLike | null>
  focus(): Promise<unknown>
}

export type ClientsLike = {
  matchAll(options: { type: 'window' }): Promise<readonly WindowClientLike[]>
  openWindow(url: string): Promise<unknown>
}

async function navigateExisting(client: WindowClientLike, url: string): Promise<boolean> {
  try {
    const target = (await client.navigate(url)) ?? client
    try {
      await target.focus()
    } catch {
      return true
    }
    return true
  } catch {
    return false
  }
}

export async function openUrl(clients: ClientsLike, url: string): Promise<void> {
  const [client] = await clients.matchAll({ type: 'window' })
  if (client && (await navigateExisting(client, url))) return
  await clients.openWindow(url)
}
