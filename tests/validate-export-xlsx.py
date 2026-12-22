from pathlib import Path
from zipfile import ZipFile
import xml.etree.ElementTree as ET
from datetime import datetime
from openpyxl import load_workbook
folder=Path('verification')
for name in ['export-ficticio.xlsx','export-sem-valores-ficticio.xlsx']:
    file=folder/name
    with ZipFile(file) as archive:
        assert archive.testzip() is None
        for entry in archive.namelist():
            if entry.endswith('.xml') or entry.endswith('.rels'):
                ET.fromstring(archive.read(entry))
    book=load_workbook(file)
    assert book.sheetnames==['Resumo','Por UF','Entregas','Prazos','Cargas','Propostas','Filtros']
    assert len(book['Resumo']._charts)==3
    assert book['Cargas'].freeze_panes=='A2'
    assert book['Cargas'].auto_filter.ref
    headers={c.value:c.column for c in book['Cargas'][1]}
    assert isinstance(book['Cargas'].cell(2,headers['Data']).value,datetime)
    assert book['Cargas'].cell(2,headers['CNPJ de destino']).data_type=='s'
    for row in book['Cargas']:
        for cell in row:
            assert cell.data_type!='f'
    if name=='export-ficticio.xlsx':
        cell=book['Cargas'].cell(2,headers['Frete escolhido da carga'])
        assert cell.data_type=='n' and cell.value==150
        assert 'R$' in cell.number_format
        assert any(cell.value=='=SUM(1,2)' and cell.data_type=='s' for row in book['Cargas'] for cell in row)
    else:
        assert 'Frete escolhido da carga' not in headers
    roundtrip=folder/('roundtrip-'+name)
    book.save(roundtrip)
    assert len(load_workbook(roundtrip)['Resumo']._charts)==3
print('XLSX interoperability: ZIP CRC, XML, seven sheets, three native charts, currency, dates, literal text, access restrictions and openpyxl round-trip passed. Fictional data only.')
