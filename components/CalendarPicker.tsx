'use client'

import React, { useState } from 'react'
import {
  format,
  addMonths,
  subMonths,
  startOfMonth,
  endOfMonth,
  startOfWeek,
  endOfWeek,
  eachDayOfInterval,
  isSameMonth,
  isSameDay,
  isToday,
  isBefore,
  isAfter,
  addDays,
  startOfDay,
} from 'date-fns'
import { ChevronLeft, ChevronRight } from 'lucide-react'
import { MAX_DAYS_AHEAD } from '@/utils/slotGenerator'

interface CalendarPickerProps {
  selectedDate: Date
  onSelectDate: (date: Date) => void
  maxDaysAhead?: number
  allowPast?: boolean
}

const WEEKDAYS = ['Sat', 'Sun', 'Mon', 'Tue', 'Wed', 'Thu', 'Fri']

export default function CalendarPicker({
  selectedDate,
  onSelectDate,
  maxDaysAhead = MAX_DAYS_AHEAD,
  allowPast = false,
}: CalendarPickerProps) {
  const [currentMonth, setCurrentMonth] = useState<Date>(startOfMonth(selectedDate))

  const today = startOfDay(new Date())
  const maxDate = addDays(today, maxDaysAhead)

  // Weeks start on Saturday, as is common in Bangladesh
  const days = eachDayOfInterval({
    start: startOfWeek(startOfMonth(currentMonth), { weekStartsOn: 6 }),
    end: endOfWeek(endOfMonth(currentMonth), { weekStartsOn: 6 }),
  })

  const canGoPrev = allowPast || !isBefore(endOfMonth(subMonths(currentMonth, 1)), today)
  const canGoNext = !isAfter(startOfMonth(addMonths(currentMonth, 1)), maxDate)

  return (
    <div className="card p-4 animate-scale-in">
      <div className="mb-3 flex items-center justify-between">
        <span className="font-display text-base font-semibold text-slate-900">{format(currentMonth, 'MMMM yyyy')}</span>
        <div className="flex items-center gap-1">
          <button
            type="button"
            onClick={() => canGoPrev && setCurrentMonth(subMonths(currentMonth, 1))}
            disabled={!canGoPrev}
            aria-label="Previous month"
            className="btn-ghost btn-sm !px-2"
          >
            <ChevronLeft className="h-4 w-4" />
          </button>
          <button
            type="button"
            onClick={() => canGoNext && setCurrentMonth(addMonths(currentMonth, 1))}
            disabled={!canGoNext}
            aria-label="Next month"
            className="btn-ghost btn-sm !px-2"
          >
            <ChevronRight className="h-4 w-4" />
          </button>
        </div>
      </div>

      <div className="mb-1 grid grid-cols-7 gap-1 text-center">
        {WEEKDAYS.map((d) => (
          <div key={d} className="py-1 text-[11px] font-semibold uppercase tracking-wide text-slate-400">
            {d}
          </div>
        ))}
      </div>

      <div className="grid grid-cols-7 gap-1">
        {days.map((day) => {
          const selected = isSameDay(day, selectedDate)
          const disabled = (!allowPast && isBefore(day, today)) || isAfter(day, maxDate)
          const outside = !isSameMonth(day, currentMonth)
          return (
            <button
              key={day.toISOString()}
              type="button"
              disabled={disabled}
              onClick={() => onSelectDate(day)}
              className={`relative flex h-10 items-center justify-center rounded-xl text-sm transition ${
                disabled
                  ? 'cursor-not-allowed text-slate-300'
                  : selected
                    ? 'bg-pitch-600 font-semibold text-white shadow-md shadow-pitch-600/30'
                    : isToday(day)
                      ? 'font-semibold text-pitch-700 ring-1 ring-pitch-300 hover:bg-pitch-50'
                      : outside
                        ? 'text-slate-400 hover:bg-slate-100'
                        : 'text-slate-700 hover:bg-slate-100'
              }`}
            >
              {format(day, 'd')}
            </button>
          )
        })}
      </div>
    </div>
  )
}
