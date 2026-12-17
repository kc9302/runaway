# 서울시 달리기 지도
서울 보행 도로망은 실제 OpenStreetMap 자료를 사용하며, 모든 경로 탐색·인증은 로컬 데이터로 처리합니다.
- 서울 전체: [BBBike Seoul extract](https://download.bbbike.org/osm/bbbike/Seoul/)에서 가져온 실제 보행 가능한 노드 구간 913,161개를 `city_network/`에 분할 저장했습니다. 좌표계는 WGS84 `[위도, 경도]`입니다. `source.json`에 추출 범위, 출처, 준비 시각이 있습니다. 사용자 위치는 외부 길찾기 서비스에 전송하지 않습니다.
- 여의도: 별도로 준비한 상세 OSM 도로망 `yeouido_osm.json.gz`를 사용합니다. 지점 투영, 연결된 보행로 매칭, 거리 근사 루프·왕복 경로 생성을 제공합니다.
- 표시: `https://tiles.osm.kr/hot/{z}/{x}/{y}.png` 실제 지도 타일을 사용합니다. 최초 표시 영역의 일부 원본 타일은 `public/map-tiles/`에 캐시되어 있습니다. 도로·공원·강의 기하와 라벨을 유지한 채 화면에서만 색감을 조정합니다.
- 출처와 이용 조건: [© OpenStreetMap contributors, ODbL 1.0](https://www.openstreetmap.org/copyright). [HOT 지도 스타일](https://github.com/hotosm/HDM-CartoCSS). 현장의 보행 제한과 임시 폐쇄를 항상 반영하는 실시간 자료는 아닙니다.
- 앱 데이터: FastAPI + SQLite `data/app.db`. 개인 기록과 예시를 구분합니다. 최초 예시는 3개 코스·12회 인증이며, 첫 실제 인증부터 사용자 기록만 통계에 반영합니다. 경로 색, 표시 레이어, 인증 효과음 설정을 함께 보존합니다.
## API
- `GET /api/state`: `courses`, `stats`, `records`, `segments`를 반환합니다. `network.status`는 `loading`/`ready`/`unavailable`입니다. 준비 중에는 예시가 없을 수 있으며 `ready`로 바뀐 뒤 새 상태를 조회하면 반영됩니다.
- `POST /api/route`: `points`는 `[위도, 경도]` 배열입니다. `manual`의 한 지점 요청은 보행로에 투영한 한 좌표와 빈 `segment_ids`를 반환합니다. 두 지점 이상은 실제 보행로로 연결합니다. `gps`는 두 지점 이상 필요합니다. `estimate`는 첫 좌표에서 출발해 `distance_km`에 가까운 보행 경로를 찾으며, 실제 운동 기록이 아닌 후보 경로입니다. 선 좌표쌍마다 대응하는 `segment_ids`를 함께 돌려줍니다.
- `POST /api/runs`: `course_id`, `name`, `color`, `coords`, `segment_ids`, `method`, `distance_km`, `duration_sec`, `request_id`를 받습니다. `course_id: null`이면 새 코스를 만듭니다. 기존 코스와 완전히 동일한 경로를 반복하려면 해당 코스의 `coords`와 `segment_ids`를 보내거나 둘 다 빈 배열로 보낼 수 있습니다. 서버가 거리와 경로 연결 여부를 보행망에서 다시 확인합니다. 같은 내용·같은 `request_id`는 한 번만 저장하고, 같은 번호를 다른 내용에 재사용하면 409입니다. 응답에는 최신 상태와 `run`이 포함됩니다.
- `PATCH /api/courses/{id}/color`: `{"color":"#FF702D"}` 형식입니다. 해당 코스와 지도 선이 새 색으로 갱신되며 최신 상태와 `ok: true`를 반환합니다.
예시 코스(한강공원 러닝, 여의도공원 루프, 샛강 산책로)와 예시 기록은 `is_sample: true`입니다. 첫 개인 인증 전에는 예시 기록만 합계에 사용하고, 이후에는 실제 인증만 더합니다. 예시 경로는 계속 남지만 실제 인증과 겹치는 구간의 인증 횟수에는 예시를 더하지 않습니다. 같은 인증에서 하나의 OSM 도로 구간을 여러 번 지나도 그 구간은 한 번만 증가합니다. 서로 다른 실제 코스가 같은 구간을 사용한 경우 가장 최근 인증 코스의 색과 실제 인증 횟수를 표시합니다. OSM 구간 키는 순서에 무관한 인접 노드 쌍(`osm:{a}:{b}`)입니다.
실제 추출과 임시 SQLite를 이용해 직접 검증하려면 `python -m backend.smoke`를 실행합니다. 앱의 DB나 실행 중인 서버는 건드리지 않습니다.
`GET`/`PATCH /api/preferences`: 인증 경로·코스 이름의 표시 여부와 효과음 설정을 SQLite에 저장합니다.
## 초보 러닝 코스 제안
`src/data/beginnerCourses.json`은 인증 기록이 아닌 읽기 전용 예시 경로 100개(서울 25개 자치구마다 4개)입니다. SQLite의 `running_courses`/`running_runs`에 넣지 않습니다. 점선 레이어만 별도로 그리며, 표시 여부는 `suggestions` 설정에 저장합니다.
- 기존 서울 OSM 보행망에서 위경도 순서의 연속된 실제 경로를 골랐습니다. 계단과 간선도로는 후보에서 제외하며, 서로 다른 제안이 같은 도로 구간을 재사용하지 않습니다. 초보 기준은 짧은 거리이며 고도·경사도 측정값은 아닙니다.
- 거리는 보행로 좌표를 따라 계산한 전체 경로 길이(왕복 포함)입니다. 시간은 1km당 8분으로 환산한 예시값입니다.
- 자치구 검증: [KOSTAT 2013 / South Korea Maps의 서울 자치구 경계](https://raw.githubusercontent.com/southkorea/seoul-maps/master/kostat/2013/json/seoul_municipalities_geo_simple.json). 모든 결과 좌표를 해당 구 경계와 대조했습니다.
- 같은 경계 자료로 재생성: `python -m backend.tools.build_suggestions /path/to/seoul_municipalities_geo_simple.json`. 서버 실행 시에는 재생성이나 외부 자료 요청이 필요하지 않습니다.
## 중급 러닝 코스 제안
`src/data/intermediateCourses.json`에는 서울 25개 자치구별 4개씩, 중급 코스 100개가 있습니다. 중급 분류는 경사가 아닌 거리(약 2.63–4.35km) 기준입니다. 시간은 초보 코스와 동일하게 8분/km로 계산합니다.
- 위와 같은 자치구 경계 자료와 함께 `python -m backend.tools.build_intermediate /path/to/seoul_municipalities_geo_simple.json`으로 재생성할 수 있습니다. 실제 연결된 OSM 보행 구간만 사용하며, 길이는 순환 또는 한 번 왕복한 경로 전체를 기준으로 합니다. 생성 시 각 좌표와 보행 구간 연결, GPS 좌표로 계산한 거리, 구별 개수를 검증합니다.
- 중급 제안은 보라색 긴 점선, 초보 제안은 청록색 짧은 점선입니다. 인증 도로보다 아래에 그리며 직접 구간 선택이나 GPS 기록 중에는 제안이 입력을 가로채지 않습니다. 중급 제안 표시 여부만 `intermediate` 설정으로 저장합니다. 코스 열람은 인증 기록이나 개인 통계를 변경하지 않습니다.
## 고급 러닝 코스 제안
`src/data/advancedCourses.json`은 서울 25개 자치구에 4개씩 배정한 고급 코스 100개의 읽기 전용 목록입니다. 고급 기준은 경사가 아니라 보행 경로의 전체 거리(10km 이상)입니다. 예상 시간은 다른 난이도와 같은 8분/km 기준입니다.
- `고급 제안 코스 (10km 이상)` 레이어는 초보·중급과 구별되는 붉은색 일점쇄선으로 표시하며, 선택한 코스도 인증 경로보다 아래에 그립니다. 직접 선택·GPS 기록 중에는 코스 탐색이 지도의 입력을 가로채지 않습니다.
- `advanced`는 `/api/preferences`에서 독립적으로 저장하는 표시 설정입니다. 기존 설정에 이 항목이 없으면 기본값은 표시입니다. 제안 코스 열람은 개인 코스·인증 기록·도로별 누적 횟수를 변경하지 않습니다.
- 실제 경로 길이는 약 10.14~14.66km이며, 왕복은 돌아오는 거리까지 포함합니다. 재생성: `python -m backend.tools.build_advanced /path/to/seoul_municipalities_geo_simple.json`. 생성 시 자치구 경계, 보행 구간의 연결, 서로 다른 코스 100개, 구별 개수, 최단거리 조건을 검증합니다.
