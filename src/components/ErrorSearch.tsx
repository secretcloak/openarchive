/** Search box for the 404 and error pages: a plain form, so it works even if scripts failed. */
export default function ErrorSearch() {
  return (
    <form className="error-search" action="/search" role="search" aria-label="Search from this page">
      <label htmlFor="error-q" className="visually-hidden">Search the library</label>
      <input id="error-q" name="q" type="search" placeholder="Search the library" />
      <button type="submit" className="btn">Search</button>
    </form>
  );
}
