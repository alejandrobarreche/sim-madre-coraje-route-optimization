// Hoja de ruta del conductor (#22). Los datos llegan ya formateados en sys.inputs.data (exports/pdf.py).
// Solo negro y grises: tiene que leerse igual impresa en blanco y negro.
#let data = json(bytes(sys.inputs.data))

#set document(title: data.title, author: "Vuelta", date: none)
#set text(font: "Libertinus Serif", size: 10.5pt, lang: "es")
#set page(
  paper: "a4",
  margin: (x: 16mm, top: 14mm, bottom: 16mm),
  footer: context [
    #set text(8.5pt)
    Vuelta · Caso Madre Coraje #h(1fr) Página #counter(page).display() de #counter(page).final().first()
  ],
)

#grid(
  columns: (15mm, 1fr),
  column-gutter: 4mm,
  align: horizon,
  image(data.logo, width: 15mm),
  [
    #text(17pt, weight: "bold", data.title) \
    #text(11pt, data.subtitle + " · " + data.vehicle)
  ],
)

#v(3mm)
#for note in data.notes [
  - #note
]
#v(2mm)

#let header = data.columns.map(c => text(weight: "bold", c))
#table(
  columns: (auto, auto, 1fr, 1.5fr, auto, auto, 13mm),
  align: (center, center, left, left, center, right, center),
  stroke: 0.5pt + black,
  inset: (x: 5pt, y: 6pt),
  fill: (_, y) => if y == 0 { luma(215) },
  table.header(..header),
  ..data.trips.map(trip => (
    ..trip.rows.map(r => (
      str(r.trip),
      str(r.order),
      text(weight: "bold", r.container_id),
      r.barrio,
      text(weight: "bold", r.arrival),
      r.kg,
      box(width: 3.2mm, height: 3.2mm, stroke: 0.8pt + black),
    )).flatten(),
    table.cell(colspan: 7, fill: luma(240), text(style: "italic", trip.summary)),
  )).flatten(),
)

#v(2mm)
*Aplazados:* #data.postponed

#v(1mm)
#grid(
  columns: data.totals.len(),
  column-gutter: 8mm,
  ..data.totals.map(t => [#text(9pt, t.at(0)) \ #text(13pt, weight: "bold", t.at(1))]),
)
