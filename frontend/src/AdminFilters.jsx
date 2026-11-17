import React from 'react';

export function AdminSearch({value, onChange, label, placeholder, count, noun}) {
  return <div className="master-search-row"><label className="master-search"><span aria-hidden="true">⌕</span><span className="sr-only">{label}</span><input type="search" value={value} onChange={event => onChange(event.target.value)} placeholder={placeholder} /></label><span className="master-result-count">{count} {noun}</span></div>;
}

export function AdminCategories({label, options, selected, onChange}) {
  return <div className="category-filters" role="tablist" aria-label={label}>{options.map(option => <button type="button" role="tab" aria-selected={selected === option.key} className={`category-filter ${selected === option.key ? 'active' : ''}`} onClick={() => onChange(option.key)} key={option.key}><span>{option.label}</span><strong>{option.count}</strong></button>)}</div>;
}
