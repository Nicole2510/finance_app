import Spinner from '../Spinner'

// While a new month loads, a soft shade covers the cards (so nothing can be
// clicked) with a spinner in the middle. It waits 300ms before showing, so a
// quick change goes straight to the new numbers. Its parent needs `relative`.
function MonthShade() {
  return (
    <div className="absolute -inset-1.5 z-10 grid animate-appear-late justify-items-center rounded-[26px] bg-[#f4f3f8]/60 backdrop-blur-[1.5px]">
      {/* Sticky, so it stays in view on a long page */}
      <Spinner label="Loading this month" className="sticky top-[40vh] self-start pt-[18vh]" />
    </div>
  )
}

export default MonthShade
