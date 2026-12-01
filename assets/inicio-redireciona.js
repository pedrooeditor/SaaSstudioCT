(function () { var p = new URLSearchParams(location.search).get('p'); if (p) location.replace('p/' + encodeURIComponent(p)); })();
