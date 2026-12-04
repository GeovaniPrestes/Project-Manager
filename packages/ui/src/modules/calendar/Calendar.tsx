import { useState } from 'react'
import {
    CalendarDays,
    ChevronLeft,
    ChevronRight
} from 'lucide-react'

import '../../app/styles/calendar.css'

type CalendarView = 'month' | 'week' | 'day'

const WEEK_DAYS = [
    'Segunda',
    'Terça',
    'Quarta',
    'Quinta',
    'Sexta',
    'Sábado',
    'Domingo'
]

function getDateKey(date: Date): string {
    const year = date.getFullYear()
    const month = String(date.getMonth() + 1).padStart(2, '0')
    const day = String(date.getDate()).padStart(2, '0')

    return `${year}-${month}-${day}`
}

function getMonday(date: Date): Date {
    const result = new Date(date)
    const day = result.getDay()

    result.setDate(result.getDate() - (day === 0 ? 6 : day - 1))
    result.setHours(0, 0, 0, 0)

    return result
}

function getVisibleDates(date: Date, view: CalendarView): Date[] {
    if (view === 'day') {
        return [new Date(date)]
    }

    if (view === 'week') {
        const monday = getMonday(date)

        return Array.from({ length: 7 }, (_, index) => {
            const current = new Date(monday)
            current.setDate(monday.getDate() + index)

            return current
        })
    }

    const firstDay = new Date(
        date.getFullYear(),
        date.getMonth(),
        1
    )

    const start = getMonday(firstDay)

    return Array.from({ length: 42 }, (_, index) => {
        const current = new Date(start)
        current.setDate(start.getDate() + index)

        return current
    })
}

function Calendar() {
    const [selectedDate, setSelectedDate] = useState(() => new Date())
    const [view, setView] = useState<CalendarView>('month')

    const today = new Date()
    const visibleDates = getVisibleDates(selectedDate, view)

    const periodLabel = (() => {
        if (view === 'day') {
            return selectedDate.toLocaleDateString('pt-BR', {
                weekday: 'long',
                day: 'numeric',
                month: 'long',
                year: 'numeric'
            })
        }

        if (view === 'week') {
            const dates = getVisibleDates(selectedDate, 'week')
            const first = dates[0]
            const last = dates[6]

            if (first.getMonth() === last.getMonth()) {
                return `${first.getDate()} a ${last.getDate()} de ${last.toLocaleDateString('pt-BR', {
                    month: 'long',
                    year: 'numeric'
                })}`
            }

            return `${first.toLocaleDateString('pt-BR', {
                day: 'numeric',
                month: 'short'
            })} a ${last.toLocaleDateString('pt-BR', {
                day: 'numeric',
                month: 'short',
                year: 'numeric'
            })}`
        }

        return selectedDate.toLocaleDateString('pt-BR', {
            month: 'long',
            year: 'numeric'
        })
    })()

    function navigatePeriod(direction: number) {
        const next = new Date(selectedDate)

        if (view === 'month') {
            const currentDay = next.getDate()

            next.setDate(1)
            next.setMonth(next.getMonth() + direction)

            const lastDay = new Date(
                next.getFullYear(),
                next.getMonth() + 1,
                0
            ).getDate()

            next.setDate(Math.min(currentDay, lastDay))
        } else if (view === 'week') {
            next.setDate(next.getDate() + direction * 7)
        } else {
            next.setDate(next.getDate() + direction)
        }

        setSelectedDate(next)
    }

    function goToToday() {
        setSelectedDate(new Date())
    }

    return (
        <div className="calendar-page">
            <div className="calendar-toolbar">
                <div className="calendar-title">
                    <CalendarDays size={22} />

                    <div>
                        <h1>Calendário</h1>
                        <span>Organize seus dias e compromissos</span>
                    </div>
                </div>

                <div className="calendar-toolbar-actions">
                    <div className="calendar-navigation">
                        <button
                            type="button"
                            onClick={() => navigatePeriod(-1)}
                            title="Período anterior"
                        >
                            <ChevronLeft size={18} />
                        </button>

                        <button
                            type="button"
                            onClick={() => navigatePeriod(1)}
                            title="Próximo período"
                        >
                            <ChevronRight size={18} />
                        </button>
                    </div>

                    <button
                        type="button"
                        className="calendar-today-button"
                        onClick={goToToday}
                    >
                        Hoje
                    </button>

                    <div className="calendar-view-selector">
                        <button
                            type="button"
                            className={view === 'month' ? 'active' : ''}
                            onClick={() => setView('month')}
                        >
                            Mês
                        </button>

                        <button
                            type="button"
                            className={view === 'week' ? 'active' : ''}
                            onClick={() => setView('week')}
                        >
                            Semana
                        </button>

                        <button
                            type="button"
                            className={view === 'day' ? 'active' : ''}
                            onClick={() => setView('day')}
                        >
                            Dia
                        </button>
                    </div>
                </div>
            </div>

            <div className="calendar-period">
                {periodLabel}
            </div>

            <div className={`calendar-grid ${view}`}>
                {(view === 'day'
                    ? [selectedDate.toLocaleDateString('pt-BR', { weekday: 'long' })]
                    : WEEK_DAYS
                ).map(day => (
                    <div
                        key={day}
                        className="calendar-weekday"
                    >
                        {day}
                    </div>
                ))}

                {visibleDates.map(date => {
                    const dateKey = getDateKey(date)
                    const isToday = dateKey === getDateKey(today)
                    const isSelected = dateKey === getDateKey(selectedDate)
                    const isCurrentMonth =
                        date.getMonth() === selectedDate.getMonth()

                    return (
                        <button
                            key={dateKey}
                            type="button"
                            className={[
                                'calendar-day',
                                isToday ? 'today' : '',
                                isSelected ? 'selected' : '',
                                !isCurrentMonth && view === 'month'
                                    ? 'outside-month'
                                    : ''
                            ].filter(Boolean).join(' ')}
                            onClick={() => setSelectedDate(new Date(date))}
                        >
                            <span className="calendar-day-number">
                                {date.getDate()}
                            </span>
                        </button>
                    )
                })}
            </div>
        </div>
    )
}

export default Calendar
