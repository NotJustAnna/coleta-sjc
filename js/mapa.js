(function () {
  'use strict';

  if (typeof L === 'undefined') {
    console.error('Leaflet não carregou — verifique a conexão com o CDN.');
    return;
  }

  var SJC_CENTRO = [-23.223, -45.895];
  var mapa = L.map('mapa', {
    center: SJC_CENTRO,
    zoom: 12,
    scrollWheelZoom: true,
  });

  L.tileLayer('https://{s}.tile.openstreetmap.org/{z}/{x}/{y}.png', {
    maxZoom: 19,
    attribution:
      '&copy; <a href="https://www.openstreetmap.org/copyright" target="_blank" rel="noopener">OpenStreetMap</a>',
  }).addTo(mapa);

  // --- Ícone customizado por tipo principal ---
  // Usamos a cor do tipo "dominante" no ponto (ou cinza-chrome se aceitar muita coisa)
  function criarIcone(cor) {
    var svg =
      '<svg xmlns="http://www.w3.org/2000/svg" width="30" height="40" viewBox="0 0 30 40">' +
      '<path d="M15 0 C6.7 0 0 6.7 0 15 c0 11.2 15 25 15 25 s15-13.8 15-25 C30 6.7 23.3 0 15 0 z" fill="' +
      cor +
      '" stroke="#fff" stroke-width="2"/>' +
      '<circle cx="15" cy="15" r="5" fill="#fff"/>' +
      '</svg>';
    return L.divIcon({
      className: 'pev-icone',
      html: svg,
      iconSize: [30, 40],
      iconAnchor: [15, 40],
      popupAnchor: [0, -36],
    });
  }

  var LABELS_TIPO = {
    reciclaveis: 'Recicláveis',
    eletroeletronicos: 'Eletroeletrônicos',
    entulho: 'Entulho',
    volumosos: 'Volumosos',
    podas: 'Podas',
    oleo: 'Óleo de cozinha',
    pneus: 'Pneus',
  };

  var iconePadrao = criarIcone('#153a3a');
  var iconeEspecifico = criarIcone('#c4541c');

  // --- Estado ---
  var todosPontos = []; // { feature, marker, cardEl }
  var filtrosAtivos = new Set();
  var termoBusca = '';

  function normalizar(s) {
    return (s || '')
      .toLowerCase()
      .normalize('NFD')
      .replace(/[\u0300-\u036f]/g, '');
  }

  // --- Carrega GeoJSON ---
  fetch('data/pevs.geojson')
    .then(function (resp) {
      if (!resp.ok) throw new Error('HTTP ' + resp.status);
      return resp.json();
    })
    .then(function (geojson) {
      renderizar(geojson.features);
    })
    .catch(function (err) {
      console.error('Erro ao carregar PEVs:', err);
      var lista = document.getElementById('lista-container');
      if (lista) {
        lista.innerHTML =
          '<p class="aviso-vazio">Não foi possível carregar os pontos. Recarregue a página ou verifique sua conexão.</p>';
      }
    });

  function renderizar(features) {
    var listaContainer = document.getElementById('lista-container');
    listaContainer.innerHTML = '';

    features.forEach(function (feat) {
      var prop = feat.properties;
      var coord = feat.geometry.coordinates; // [lng, lat]
      var latlng = [coord[1], coord[0]];

      // Ícone: laranja se for ponto específico (Coopertech), chrome se for PEV geral
      var icone = prop.tipos.length === 1 ? iconeEspecifico : iconePadrao;

      var marker = L.marker(latlng, {
        icon: icone,
        title: prop.nome,
        alt: prop.nome + ' — ' + prop.endereco,
        keyboard: true,
      });

      marker.bindPopup(criarHTMLPopup(prop, latlng), {
        maxWidth: 300,
      });
      marker.addTo(mapa);

      // Card na lista lateral
      var card = document.createElement('button');
      card.type = 'button';
      card.className = 'card-pev';
      card.innerHTML =
        '<div class="nome">' +
        escaparHTML(prop.nome) +
        '</div>' +
        '<div class="end">' +
        escaparHTML(prop.endereco) +
        '</div>' +
        '<span class="regiao-tag">' +
        escaparHTML(prop.regiao) +
        '</span>';

      card.addEventListener('click', function () {
        mapa.flyTo(latlng, 16, { duration: 0.6 });
        marker.openPopup();
      });

      listaContainer.appendChild(card);
      todosPontos.push({ feature: feat, marker: marker, cardEl: card });
    });

    conectarFiltros();
    conectarBusca();
    atualizarVisibilidade();
  }

  function criarHTMLPopup(prop, latlng) {
    var tiposBadges = prop.tipos
      .map(function (t) {
        return '<span class="popup-tipo-badge">' + escaparHTML(LABELS_TIPO[t] || t) + '</span>';
      })
      .join('');

    var gmapsUrl =
      'https://www.google.com/maps/search/?api=1&query=' + latlng[0] + ',' + latlng[1];

    var aprox = prop.coord_aprox
      ? '<p class="popup-aprox">Coordenada aproximada — use o endereço para navegar.</p>'
      : '';

    return (
      '<div class="popup-titulo">' +
      escaparHTML(prop.nome) +
      '</div>' +
      '<div class="popup-endereco">' +
      escaparHTML(prop.endereco) +
      '<br>' +
      escaparHTML(prop.bairro) +
      ' · ' +
      escaparHTML(prop.regiao) +
      '</div>' +
      '<div class="popup-horario"><strong>Horário:</strong> ' +
      escaparHTML(prop.horario_detalhe) +
      '</div>' +
      '<div class="popup-tipos">' +
      tiposBadges +
      '</div>' +
      '<a class="popup-link-mapa" href="' +
      gmapsUrl +
      '" target="_blank" rel="noopener">Abrir no Google Maps →</a>' +
      aprox
    );
  }

  function escaparHTML(s) {
    var div = document.createElement('div');
    div.textContent = s == null ? '' : String(s);
    return div.innerHTML;
  }

  // --- Filtros (chips) ---
  function conectarFiltros() {
    var chips = document.querySelectorAll('#chips-filtros .chip');
    chips.forEach(function (chip) {
      chip.addEventListener('click', function () {
        var tipo = chip.dataset.tipo;
        var pressionado = chip.getAttribute('aria-pressed') === 'true';
        if (pressionado) {
          chip.setAttribute('aria-pressed', 'false');
          filtrosAtivos.delete(tipo);
        } else {
          chip.setAttribute('aria-pressed', 'true');
          filtrosAtivos.add(tipo);
        }
        atualizarVisibilidade();
      });
    });
  }

  // --- Busca por bairro/endereço ---
  function conectarBusca() {
    var input = document.getElementById('busca-bairro');
    if (!input) return;
    var timer;
    input.addEventListener('input', function () {
      clearTimeout(timer);
      timer = setTimeout(function () {
        termoBusca = normalizar(input.value.trim());
        atualizarVisibilidade();
      }, 150);
    });
  }

  // --- Aplica busca + filtros ---
  function atualizarVisibilidade() {
    var visiveis = 0;

    todosPontos.forEach(function (p) {
      var prop = p.feature.properties;

      // Filtro por tipo: ponto precisa aceitar TODOS os tipos ativos (AND)
      var passaFiltro = true;
      if (filtrosAtivos.size > 0) {
        for (var tipo of filtrosAtivos) {
          if (prop.tipos.indexOf(tipo) === -1) {
            passaFiltro = false;
            break;
          }
        }
      }

      // Busca textual
      var passaBusca = true;
      if (termoBusca) {
        var haystack = normalizar(
          prop.nome + ' ' + prop.bairro + ' ' + prop.endereco + ' ' + prop.regiao
        );
        passaBusca = haystack.indexOf(termoBusca) !== -1;
      }

      var visivel = passaFiltro && passaBusca;

      if (visivel) {
        if (!mapa.hasLayer(p.marker)) p.marker.addTo(mapa);
        p.cardEl.style.display = '';
        visiveis++;
      } else {
        if (mapa.hasLayer(p.marker)) mapa.removeLayer(p.marker);
        p.cardEl.style.display = 'none';
      }
    });

    var contador = document.getElementById('contador-pevs');
    if (contador) contador.textContent = visiveis;

    var listaContainer = document.getElementById('lista-container');
    var vazio = listaContainer.querySelector('.aviso-vazio');
    if (visiveis === 0) {
      if (!vazio) {
        var p = document.createElement('p');
        p.className = 'aviso-vazio';
        p.textContent = 'Nenhum ponto encontrado com os filtros atuais. Tente remover algum filtro ou limpar a busca.';
        listaContainer.appendChild(p);
      }
    } else if (vazio) {
      vazio.remove();
    }
  }
})();
