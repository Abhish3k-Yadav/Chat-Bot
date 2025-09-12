import React, { useState, useEffect } from 'react';

interface CalendarEvent {
  id: string;
  title: string;
  start: string;
  end: string;
  doctor: string;
  patientName?: string;
}

interface CalendarProps {
  isVisible: boolean;
  onClose: () => void;
}

export const Calendar: React.FC<CalendarProps> = ({ isVisible, onClose }) => {
  const [currentDate, setCurrentDate] = useState(new Date());
  const [events, setEvents] = useState<CalendarEvent[]>([]);
  const [selectedDate, setSelectedDate] = useState<Date | null>(null);

  useEffect(() => {
    // Listen for appointment events from localStorage or API
    const storedEvents = localStorage.getItem('calendarEvents');
    if (storedEvents) {
      try {
        setEvents(JSON.parse(storedEvents));
      } catch (error) {
        console.error('Error parsing stored events:', error);
      }
    }

    // Add event listener for new appointments
    const handleNewAppointment = (event: CustomEvent) => {
      const newEvent: CalendarEvent = {
        id: event.detail.id || Date.now().toString(),
        title: `Dr. ${event.detail.doctor} - ${event.detail.patientName}`,
        start: `${event.detail.date}T${event.detail.time}:00`,
        end: `${event.detail.date}T${event.detail.time}:30`, // 30 min appointments
        doctor: event.detail.doctor,
        patientName: event.detail.patientName,
      };

      setEvents((prev) => {
        const updated = [...prev, newEvent];
        localStorage.setItem('calendarEvents', JSON.stringify(updated));
        return updated;
      });
    };

    window.addEventListener(
      'newAppointment',
      handleNewAppointment as EventListener
    );
    return () => {
      window.removeEventListener(
        'newAppointment',
        handleNewAppointment as EventListener
      );
    };
  }, []);

  const getDaysInMonth = (date: Date) => {
    const year = date.getFullYear();
    const month = date.getMonth();
    const firstDay = new Date(year, month, 1);
    const lastDay = new Date(year, month + 1, 0);
    const daysInMonth = lastDay.getDate();
    const startingDayOfWeek = firstDay.getDay();

    const days = [];

    // Add empty cells for days before the first day of the month
    for (let i = 0; i < startingDayOfWeek; i++) {
      days.push(null);
    }

    // Add all days of the month
    for (let i = 1; i <= daysInMonth; i++) {
      days.push(new Date(year, month, i));
    }

    return days;
  };

  const getEventsForDate = (date: Date | null) => {
    if (!date) return [];
    const dateStr = date.toISOString().split('T')[0];
    return events.filter((event) => event.start.startsWith(dateStr));
  };

  const formatTime = (dateTime: string) => {
    const date = new Date(dateTime);
    return date.toLocaleTimeString([], { hour: '2-digit', minute: '2-digit' });
  };

  const navigateMonth = (direction: 'prev' | 'next') => {
    setCurrentDate((prev) => {
      const newDate = new Date(prev);
      newDate.setMonth(newDate.getMonth() + (direction === 'next' ? 1 : -1));
      return newDate;
    });
  };

  const monthNames = [
    'January',
    'February',
    'March',
    'April',
    'May',
    'June',
    'July',
    'August',
    'September',
    'October',
    'November',
    'December',
  ];

  const dayNames = ['Sun', 'Mon', 'Tue', 'Wed', 'Thu', 'Fri', 'Sat'];

  if (!isVisible) return null;

  return (
    <div className="calendar-overlay">
      <div className="calendar-modal">
        <div className="calendar-header">
          <h2>📅 Appointment Calendar</h2>
          <button className="close-button" onClick={onClose}>
            ✕
          </button>
        </div>

        <div className="calendar-navigation">
          <button onClick={() => navigateMonth('prev')}>‹</button>
          <h3>
            {monthNames[currentDate.getMonth()]} {currentDate.getFullYear()}
          </h3>
          <button onClick={() => navigateMonth('next')}>›</button>
        </div>

        <div className="calendar-grid">
          <div className="calendar-weekdays">
            {dayNames.map((day) => (
              <div key={day} className="weekday">
                {day}
              </div>
            ))}
          </div>

          <div className="calendar-days">
            {getDaysInMonth(currentDate).map((day, index) => {
              const dayEvents = getEventsForDate(day);
              const isSelected =
                selectedDate &&
                day &&
                selectedDate.toDateString() === day.toDateString();
              const isToday =
                day && day.toDateString() === new Date().toDateString();

              return (
                <div
                  key={index}
                  className={`calendar-day ${!day ? 'empty' : ''} ${
                    isSelected ? 'selected' : ''
                  } ${isToday ? 'today' : ''} ${
                    dayEvents.length > 0 ? 'has-events' : ''
                  }`}
                  onClick={() => day && setSelectedDate(day)}
                >
                  {day && (
                    <>
                      <span className="day-number">{day.getDate()}</span>
                      {dayEvents.length > 0 && (
                        <div className="event-dots">
                          {dayEvents.slice(0, 3).map((event, i) => (
                            <div
                              key={i}
                              className="event-dot"
                              title={event.title}
                            ></div>
                          ))}
                          {dayEvents.length > 3 && (
                            <span className="more-events">
                              +{dayEvents.length - 3}
                            </span>
                          )}
                        </div>
                      )}
                    </>
                  )}
                </div>
              );
            })}
          </div>
        </div>

        {selectedDate && (
          <div className="selected-date-events">
            <h4>Appointments for {selectedDate.toLocaleDateString()}</h4>
            <div className="events-list">
              {getEventsForDate(selectedDate).length === 0 ? (
                <p className="no-events">No appointments scheduled</p>
              ) : (
                getEventsForDate(selectedDate).map((event) => (
                  <div key={event.id} className="event-item">
                    <div className="event-time">
                      {formatTime(event.start)} - {formatTime(event.end)}
                    </div>
                    <div className="event-title">{event.title}</div>
                  </div>
                ))
              )}
            </div>
          </div>
        )}

        <style
          dangerouslySetInnerHTML={{
            __html: `
            .calendar-overlay {
              position: fixed;
              top: 0;
              left: 0;
              right: 0;
              bottom: 0;
              background: rgba(0, 0, 0, 0.5);
              backdrop-filter: blur(5px);
              display: flex;
              align-items: center;
              justify-content: center;
              z-index: 1000;
              animation: fadeIn 0.3s ease-out;
            }

            .calendar-modal {
              background: white;
              border-radius: 20px;
              padding: 2rem;
              max-width: 600px;
              width: 90%;
              max-height: 80vh;
              overflow-y: auto;
              box-shadow: 0 20px 60px rgba(0, 0, 0, 0.3);
              animation: slideUp 0.3s ease-out;
            }

            .calendar-header {
              display: flex;
              justify-content: space-between;
              align-items: center;
              margin-bottom: 1.5rem;
            }

            .calendar-header h2 {
              margin: 0;
              color: #2d3748;
              font-size: 1.5rem;
              font-weight: 700;
            }

            .close-button {
              background: none;
              border: none;
              font-size: 1.5rem;
              cursor: pointer;
              color: #718096;
              padding: 0.25rem;
              border-radius: 8px;
              transition: all 0.2s ease;
            }

            .close-button:hover {
              background: #f7fafc;
              color: #2d3748;
            }

            .calendar-navigation {
              display: flex;
              justify-content: space-between;
              align-items: center;
              margin-bottom: 1.5rem;
            }

            .calendar-navigation button {
              background: linear-gradient(135deg, #667eea 0%, #764ba2 100%);
              color: white;
              border: none;
              width: 40px;
              height: 40px;
              border-radius: 50%;
              cursor: pointer;
              font-size: 1.2rem;
              transition: all 0.2s ease;
            }

            .calendar-navigation button:hover {
              transform: scale(1.1);
              box-shadow: 0 4px 15px rgba(102, 126, 234, 0.3);
            }

            .calendar-navigation h3 {
              margin: 0;
              color: #2d3748;
              font-size: 1.25rem;
              font-weight: 600;
            }

            .calendar-grid {
              border: 1px solid #e2e8f0;
              border-radius: 12px;
              overflow: hidden;
            }

            .calendar-weekdays {
              display: grid;
              grid-template-columns: repeat(7, 1fr);
              background: linear-gradient(135deg, #667eea 0%, #764ba2 100%);
            }

            .weekday {
              padding: 1rem 0.5rem;
              text-align: center;
              color: white;
              font-weight: 600;
              font-size: 0.875rem;
            }

            .calendar-days {
              display: grid;
              grid-template-columns: repeat(7, 1fr);
              gap: 1px;
              background: #e2e8f0;
            }

            .calendar-day {
              background: white;
              min-height: 80px;
              padding: 0.5rem;
              cursor: pointer;
              transition: all 0.2s ease;
              position: relative;
              display: flex;
              flex-direction: column;
              align-items: flex-start;
            }

            .calendar-day:not(.empty):hover {
              background: #f7fafc;
              transform: scale(1.02);
            }

            .calendar-day.empty {
              cursor: default;
              background: #f8f9fa;
            }

            .calendar-day.selected {
              background: rgba(102, 126, 234, 0.1);
              border: 2px solid #667eea;
            }

            .calendar-day.today {
              background: rgba(72, 187, 120, 0.1);
              border: 2px solid #48bb78;
            }

            .calendar-day.has-events {
              background: rgba(102, 126, 234, 0.05);
            }

            .day-number {
              font-weight: 600;
              color: #2d3748;
              font-size: 0.875rem;
            }

            .event-dots {
              display: flex;
              flex-wrap: wrap;
              gap: 2px;
              margin-top: 0.25rem;
            }

            .event-dot {
              width: 6px;
              height: 6px;
              border-radius: 50%;
              background: #667eea;
            }

            .more-events {
              font-size: 0.6rem;
              color: #718096;
              font-weight: 600;
            }

            .selected-date-events {
              margin-top: 1.5rem;
              padding-top: 1.5rem;
              border-top: 1px solid #e2e8f0;
            }

            .selected-date-events h4 {
              margin: 0 0 1rem 0;
              color: #2d3748;
              font-size: 1.1rem;
              font-weight: 600;
            }

            .events-list {
              max-height: 200px;
              overflow-y: auto;
            }

            .no-events {
              color: #718096;
              font-style: italic;
              text-align: center;
              padding: 1rem;
              margin: 0;
            }

            .event-item {
              padding: 0.75rem;
              border: 1px solid #e2e8f0;
              border-radius: 8px;
              margin-bottom: 0.5rem;
              background: #f8f9fa;
            }

            .event-time {
              font-size: 0.875rem;
              color: #667eea;
              font-weight: 600;
            }

            .event-title {
              font-weight: 500;
              color: #2d3748;
              margin-top: 0.25rem;
            }

            @keyframes fadeIn {
              from { opacity: 0; }
              to { opacity: 1; }
            }

            @keyframes slideUp {
              from { 
                opacity: 0; 
                transform: translateY(20px) scale(0.95); 
              }
              to { 
                opacity: 1; 
                transform: translateY(0) scale(1); 
              }
            }

            @media (max-width: 768px) {
              .calendar-modal {
                width: 95%;
                padding: 1.5rem;
              }

              .calendar-day {
                min-height: 60px;
                padding: 0.25rem;
              }

              .weekday {
                padding: 0.75rem 0.25rem;
                font-size: 0.8rem;
              }

              .day-number {
                font-size: 0.8rem;
              }
            }
          `,
          }}
        />
      </div>
    </div>
  );
};
