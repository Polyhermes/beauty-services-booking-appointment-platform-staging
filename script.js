const STORAGE_KEY = 'beauty-booking-prototype-v1';
const workingDays = [2, 3, 4, 5]; // Tuesday-Friday
const businessStart = '10:00';
const businessEnd = '18:00';

const defaultServices = [
  { id: 'lash-lamination', name: 'Lash lamination', duration: 60, durationLabel: '1 hour', price: 45, requestOnly: false, active: true },
  { id: 'eyebrow-lamination', name: 'Eyebrow lamination', duration: 60, durationLabel: '1 hour', price: 40, requestOnly: false, active: true },
  { id: 'lash-eyebrow-lamination', name: 'Lash & Eyebrow lamination', duration: 120, durationLabel: '2 hours', price: 75, requestOnly: false, active: true },
  { id: 'lip-blushing', name: 'Lip blushing', duration: 120, durationLabel: '2 hours', price: 120, requestOnly: false, active: true },
  { id: 'bridal-makeup-package', name: 'Bridal makeup package', duration: 'request', durationLabel: 'Request only', price: 0, requestOnly: true, active: true },
  { id: 'makeup-appointments', name: 'Makeup appointments', duration: 'request', durationLabel: 'Request only', price: 0, requestOnly: true, active: true }
];

function initialState() {
  return { services: defaultServices, appointments: [], requests: [], blockedTimes: [] };
}

function loadState() {
  try {
    return JSON.parse(localStorage.getItem(STORAGE_KEY)) || initialState();
  } catch (_error) {
    return initialState();
  }
}

function saveState() {
  localStorage.setItem(STORAGE_KEY, JSON.stringify(state));
}

let state = loadState();

const serviceGrid = document.querySelector('#service-grid');
const bookingService = document.querySelector('#booking-service');
const bookingDate = document.querySelector('#booking-date');
const bookingTime = document.querySelector('#booking-time');
const bookingForm = document.querySelector('#booking-form');
const requestService = document.querySelector('#request-service');
const requestForm = document.querySelector('#request-form');
const statusMessage = document.querySelector('#status-message');
const adminServiceList = document.querySelector('#admin-service-list');
const blockForm = document.querySelector('#block-form');
const blockedList = document.querySelector('#blocked-list');
const appointmentList = document.querySelector('#appointment-list');
const requestList = document.querySelector('#request-list');

function money(value) {
  if (!value) return 'Price on request';
  return `€${Number(value).toFixed(0)}`;
}

function minutesFromTime(time) {
  const [hours, minutes] = time.split(':').map(Number);
  return hours * 60 + minutes;
}

function timeFromMinutes(total) {
  const hours = String(Math.floor(total / 60)).padStart(2, '0');
  const minutes = String(total % 60).padStart(2, '0');
  return `${hours}:${minutes}`;
}

function getService(serviceId) {
  return state.services.find((service) => service.id === serviceId);
}

function isWorkingDay(dateValue) {
  if (!dateValue) return false;
  const day = new Date(`${dateValue}T12:00:00`).getDay();
  return workingDays.includes(day);
}

function overlaps(startA, endA, startB, endB) {
  return startA < endB && startB < endA;
}

function generateAvailableSlots(serviceId, dateValue) {
  const service = getService(serviceId);
  if (!service || service.requestOnly || !service.active || !isWorkingDay(dateValue)) return [];

  const start = minutesFromTime(businessStart);
  const end = minutesFromTime(businessEnd);
  const duration = Number(service.duration);
  const slots = [];

  for (let cursor = start; cursor + duration <= end; cursor += 30) {
    const slotStart = timeFromMinutes(cursor);
    const slotEnd = timeFromMinutes(cursor + duration);
    const conflictsAppointment = state.appointments.some((appointment) => (
      appointment.date === dateValue &&
      appointment.status !== 'cancelled' &&
      overlaps(cursor, cursor + duration, minutesFromTime(appointment.time), minutesFromTime(appointment.endTime))
    ));
    const conflictsBlock = state.blockedTimes.some((block) => (
      block.date === dateValue &&
      overlaps(cursor, cursor + duration, minutesFromTime(block.start), minutesFromTime(block.end))
    ));
    if (!conflictsAppointment && !conflictsBlock) slots.push({ start: slotStart, end: slotEnd });
  }
  return slots;
}

function createAppointment(data) {
  const service = getService(data.serviceId);
  if (!service || service.requestOnly) throw new Error('This service is request-only and cannot be booked directly.');
  const slot = generateAvailableSlots(data.serviceId, data.date).find((candidate) => candidate.start === data.time);
  if (!slot) throw new Error('Selected time is not available.');
  const appointment = {
    id: `appt-${Date.now()}`,
    serviceId: data.serviceId,
    serviceName: service.name,
    date: data.date,
    time: data.time,
    endTime: slot.end,
    clientName: data.clientName,
    clientPhone: data.clientPhone,
    clientEmail: data.clientEmail,
    status: 'pending'
  };
  state.appointments.push(appointment);
  saveState();
  return appointment;
}

function createServiceRequest(data) {
  const service = getService(data.serviceId);
  if (!service || !service.requestOnly) throw new Error('Only request-only services use this form.');
  const request = {
    id: `req-${Date.now()}`,
    serviceId: data.serviceId,
    serviceName: service.name,
    clientName: data.clientName,
    clientPhone: data.clientPhone,
    clientEmail: data.clientEmail,
    notes: data.notes,
    status: 'new'
  };
  state.requests.push(request);
  saveState();
  return request;
}

function updateServicePrice(serviceId, price) {
  const service = getService(serviceId);
  if (!service) return;
  service.price = Number(price);
  saveState();
  renderAll();
}

function toggleServiceAvailability(serviceId) {
  const service = getService(serviceId);
  if (!service) return;
  service.active = !service.active;
  saveState();
  renderAll();
}

function blockTime(date, start, end) {
  if (!date || !start || !end || minutesFromTime(start) >= minutesFromTime(end)) {
    throw new Error('Choose a valid date and time range.');
  }
  state.blockedTimes.push({ id: `block-${Date.now()}`, date, start, end });
  saveState();
  renderAll();
}

function updateAppointmentStatus(appointmentId, status) {
  const appointment = state.appointments.find((item) => item.id === appointmentId);
  if (!appointment) return;
  appointment.status = status;
  saveState();
  renderAll();
}

function updateRequestStatus(requestId, status) {
  const request = state.requests.find((item) => item.id === requestId);
  if (!request) return;
  request.status = status;
  saveState();
  renderAll();
}

function renderServices() {
  serviceGrid.innerHTML = state.services.map((service) => `
    <article class="service-card">
      <div class="card-row">
        <span class="pill">${service.requestOnly ? 'request-only' : `${service.duration} minutes`}</span>
        <span class="pill">${service.active ? 'Available' : 'Paused'}</span>
      </div>
      <h3>${service.name}</h3>
      <p>${service.requestOnly ? 'Submit a request and the client will be contacted personally.' : `Duration: ${service.durationLabel}.`}</p>
      <strong>${money(service.price)}</strong>
    </article>
  `).join('');
}

function renderSelects() {
  const bookable = state.services.filter((service) => !service.requestOnly && service.active);
  const requestOnly = state.services.filter((service) => service.requestOnly && service.active);
  bookingService.innerHTML = bookable.map((service) => `<option value="${service.id}">${service.name} — ${service.duration} minutes — ${money(service.price)}</option>`).join('');
  requestService.innerHTML = requestOnly.map((service) => `<option value="${service.id}">${service.name}</option>`).join('');
  renderSlots();
}

function renderSlots() {
  const slots = generateAvailableSlots(bookingService.value, bookingDate.value);
  bookingTime.innerHTML = slots.length
    ? slots.map((slot) => `<option value="${slot.start}">${slot.start}–${slot.end}</option>`).join('')
    : '<option value="">No available slots</option>';
}

function renderAdminServices() {
  adminServiceList.innerHTML = state.services.map((service) => `
    <div class="service-admin-row">
      <strong>${service.name}</strong>
      <label>Price <input type="number" min="0" value="${service.price}" data-price-service="${service.id}"></label>
      <button class="button secondary" type="button" data-toggle-service="${service.id}">${service.active ? 'Pause' : 'Enable'}</button>
    </div>
  `).join('');
}

function renderBlockedTimes() {
  blockedList.innerHTML = state.blockedTimes.length
    ? state.blockedTimes.map((block) => `<li>${block.date}: ${block.start}–${block.end}</li>`).join('')
    : '<li>No blocked time.</li>';
}

function renderAppointments() {
  appointmentList.innerHTML = state.appointments.length
    ? state.appointments.map((appointment) => `
      <div class="list-item">
        <strong>${appointment.serviceName}</strong>
        <span>${appointment.date} ${appointment.time}–${appointment.endTime}</span>
        <span>${appointment.clientName} · ${appointment.clientPhone}</span>
        <select data-appointment-status="${appointment.id}">
          ${['pending', 'confirmed', 'cancelled', 'completed', 'no_show'].map((status) => `<option value="${status}" ${appointment.status === status ? 'selected' : ''}>${status}</option>`).join('')}
        </select>
      </div>
    `).join('')
    : '<p>No appointments yet.</p>';
}

function renderRequests() {
  requestList.innerHTML = state.requests.length
    ? state.requests.map((request) => `
      <div class="list-item">
        <strong>${request.serviceName}</strong>
        <span>${request.clientName} · ${request.clientPhone}</span>
        <span>${request.notes}</span>
        <select data-request-status="${request.id}">
          ${['new', 'contacted', 'quoted', 'closed'].map((status) => `<option value="${status}" ${request.status === status ? 'selected' : ''}>${status}</option>`).join('')}
        </select>
      </div>
    `).join('')
    : '<p>No service requests yet.</p>';
}

function renderAll() {
  renderServices();
  renderSelects();
  renderAdminServices();
  renderBlockedTimes();
  renderAppointments();
  renderRequests();
}

bookingService.addEventListener('change', renderSlots);
bookingDate.addEventListener('change', renderSlots);

bookingForm.addEventListener('submit', (event) => {
  event.preventDefault();
  try {
    const appointment = createAppointment({
      serviceId: bookingService.value,
      date: bookingDate.value,
      time: bookingTime.value,
      clientName: document.querySelector('#client-name').value,
      clientPhone: document.querySelector('#client-phone').value,
      clientEmail: document.querySelector('#client-email').value
    });
    statusMessage.textContent = `Booking submitted: ${appointment.serviceName} on ${appointment.date} at ${appointment.time}. Status: pending.`;
    bookingForm.reset();
    renderAll();
  } catch (error) {
    statusMessage.textContent = error.message;
  }
});

requestForm.addEventListener('submit', (event) => {
  event.preventDefault();
  try {
    const request = createServiceRequest({
      serviceId: requestService.value,
      clientName: document.querySelector('#request-name').value,
      clientPhone: document.querySelector('#request-phone').value,
      clientEmail: document.querySelector('#request-email').value,
      notes: document.querySelector('#request-notes').value
    });
    statusMessage.textContent = `Request received for ${request.serviceName}. The client will be contacted personally.`;
    requestForm.reset();
    renderAll();
  } catch (error) {
    statusMessage.textContent = error.message;
  }
});

blockForm.addEventListener('submit', (event) => {
  event.preventDefault();
  try {
    blockTime(document.querySelector('#block-date').value, document.querySelector('#block-start').value, document.querySelector('#block-end').value);
    statusMessage.textContent = 'Availability block saved.';
    blockForm.reset();
  } catch (error) {
    statusMessage.textContent = error.message;
  }
});

adminServiceList.addEventListener('change', (event) => {
  if (event.target.matches('[data-price-service]')) updateServicePrice(event.target.dataset.priceService, event.target.value);
});

adminServiceList.addEventListener('click', (event) => {
  if (event.target.matches('[data-toggle-service]')) toggleServiceAvailability(event.target.dataset.toggleService);
});

appointmentList.addEventListener('change', (event) => {
  if (event.target.matches('[data-appointment-status]')) updateAppointmentStatus(event.target.dataset.appointmentStatus, event.target.value);
});

requestList.addEventListener('change', (event) => {
  if (event.target.matches('[data-request-status]')) updateRequestStatus(event.target.dataset.requestStatus, event.target.value);
});

(function setInitialDate() {
  const tomorrow = new Date();
  tomorrow.setDate(tomorrow.getDate() + 1);
  bookingDate.value = tomorrow.toISOString().slice(0, 10);
  document.querySelector('#block-date').value = bookingDate.value;
})();

renderAll();
