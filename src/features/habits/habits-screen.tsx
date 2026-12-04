import { useState } from 'react'
import { Plus } from 'lucide-react'
import { ConfirmSheet } from '@/components/confirm-sheet'
import { Sheet } from '@/components/sheet'
import type { ISODate } from '@/lib/dates'
import { archiveHabit, createHabit, deleteHabit, updateHabit } from './habits-api'
import type { Habit, HabitInput } from './habits-api'
import { HabitCard } from './habit-card'
import { HabitSheet } from './habit-sheet'
import { LevelSheet } from './level-sheet'
import { YearView } from './year-view'
import { useHabits } from './use-habits'

type Props = { today: ISODate }
type Confirm = { habit: Habit; action: 'archive' | 'delete' } | null

export function HabitsScreen({ today }: Props) {
  const month = today.slice(0, 7)
  const days = new Date(Number(month.slice(0, 4)), Number(month.slice(5, 7)), 0).getDate()
  const { habits, entries, confirmedEntries, toggle, setLevel, statusById, retry, today: currentToday } = useHabits({ from: `${month}-01`, to: `${month}-${String(days).padStart(2, '0')}` }, today)
  const [editing, setEditing] = useState<Habit | null | undefined>(undefined)
  const [level, setLevelSheet] = useState<{ habit: Habit; day: ISODate } | null>(null)
  const [confirm, setConfirm] = useState<Confirm>(null)
  const [yearHabit, setYearHabit] = useState<Habit | null>(null)
  const [manageHabit, setManageHabit] = useState<Habit | null>(null)
  const [error, setError] = useState<string | null>(null)

  async function save(input: HabitInput) {
    if (editing) await updateHabit(editing.id, input)
    else await createHabit(input)
    retry()
  }

  async function confirmAction() {
    if (!confirm) return
    try {
      if (confirm.action === 'archive') await archiveHabit(confirm.habit.id)
      else await deleteHabit(confirm.habit.id)
      setConfirm(null)
      retry()
    } catch {
      setError('Não foi possível salvar. Tente de novo.')
    }
  }

  return <div className="area-flutuante tela-habitos"><main>
    <header className="topo"><div className="linha-dia"><p className="legenda">{new Intl.DateTimeFormat('pt-BR', { month: 'long', year: 'numeric', timeZone: 'UTC' }).format(new Date(`${month}-01T12:00:00Z`))}</p></div><h1>Hábitos</h1></header>
    {statusById._load?.status === 'loading' && <div className="card vazio" role="status">Carregando hábitos…</div>}
    {statusById._load?.status === 'error' && <div className="card vazio" role="alert">{statusById._load.message}<button className="botao sec" type="button" onClick={retry}>Tentar de novo</button></div>}
    {statusById._load?.status !== 'loading' && habits.length === 0 && <section className="card vazio"><h2>Seus hábitos começam aqui</h2><p>Escolha algo que você queira acompanhar, como beber água ou ler.</p><button className="botao primario" type="button" onClick={() => setEditing(null)}>Novo hábito</button></section>}
    <div className="lista">{habits.map((habit, index) => <div key={habit.id}>
      <HabitCard habit={habit} entries={entries} confirmedEntries={confirmedEntries} today={currentToday} month={month} onToggle={toggle} onLevel={(selectedHabit, date) => setLevelSheet({ habit: selectedHabit, day: date })} onYear={setYearHabit} onManage={setManageHabit} status={statusById[habit.id]} open={index === 0} />
    </div>)}</div>
    {yearHabit && <YearView habit={yearHabit} entries={entries} today={currentToday} onBack={() => setYearHabit(null)} />}
    {error && <p role="alert">{error}</p>}
  </main>
    <button className="flutuante" type="button" aria-label="Novo hábito" onClick={() => setEditing(null)}><Plus aria-hidden="true" /></button>
    {editing !== undefined && <HabitSheet habit={editing ?? undefined} onClose={() => setEditing(undefined)} onSave={save} />}
    {manageHabit && <Sheet title={`Opções de ${manageHabit.name}`} onClose={() => setManageHabit(null)}><div className="janela-corpo"><button className="botao sec" type="button" onClick={() => { setEditing(manageHabit); setManageHabit(null) }}>Editar hábito</button><button className="botao sec" type="button" onClick={() => { setConfirm({ habit: manageHabit, action: 'archive' }); setManageHabit(null) }}>Arquivar hábito</button><button className="botao perigo" type="button" onClick={() => { setConfirm({ habit: manageHabit, action: 'delete' }); setManageHabit(null) }}>Apagar hábito</button></div></Sheet>}
    {level && <LevelSheet habit={level.habit} date={level.day} hasEntry={entries.has(`${level.habit.id}|${level.day}`)} onLevel={setLevel} onClose={() => setLevelSheet(null)} />}
    {confirm && <ConfirmSheet title={confirm.action === 'delete' ? `Apagar “${confirm.habit.name}”?` : `Arquivar “${confirm.habit.name}”?`} description={confirm.action === 'delete' ? 'O hábito e todos os registros dele serão apagados. Não dá para desfazer.' : 'O hábito sai da lista e da nota diária. O histórico continua guardado.'} confirmLabel={confirm.action === 'delete' ? 'Apagar hábito' : 'Arquivar hábito'} keepLabel="Manter hábito" isDanger={confirm.action === 'delete'} onConfirm={confirmAction} onKeep={() => setConfirm(null)} />}
  </div>
}
