// 由 scripts/build-seed-bundle.js 从 seed-trees/*.json 生成，请勿手改。
(function (root) {
  root.FOREST_SEED_TREES = {
    "k9-math": {
      "format": "forest-tree/v1",
      "tree": {
        "id": "k9-math",
        "name": "K9 数学",
        "domain": "k9-math",
        "note": "种子树：按自然脉络组织（数→运算→代数→几何），不按年级。内容对齐义务教育课标知识点，组织按逻辑推演。version 用 seed 占位（正式版替换为内容哈希）。"
      },
      "nodes": [
        {
          "id": "natural-numbers",
          "title": "自然数",
          "goal": "读写、比较自然数，理解 0 与计数",
          "estMinutes": 10,
          "verifyHint": "解释自然数是什么，举 3 个例子并从小到大排序",
          "ownership": "group",
          "ownerId": null,
          "version": "seed-1",
          "versions": [
            "seed-1"
          ]
        },
        {
          "id": "integers",
          "title": "整数",
          "goal": "理解负数，会整数的加减乘除与大小比较",
          "estMinutes": 12,
          "verifyHint": "在数轴上标出 -3、0、5，解释负数为什么存在",
          "ownership": "group",
          "ownerId": null,
          "version": "seed-1",
          "versions": [
            "seed-1"
          ]
        },
        {
          "id": "rational-numbers",
          "title": "有理数",
          "goal": "理解分数与小数是有理数，能进行有理数四则运算",
          "estMinutes": 15,
          "verifyHint": "算一道分数混合运算，并解释每一步的法则",
          "ownership": "group",
          "ownerId": null,
          "version": "seed-1",
          "versions": [
            "seed-1"
          ]
        },
        {
          "id": "real-numbers",
          "title": "实数",
          "goal": "理解无理数（√2、π），区分有理数与无理数",
          "estMinutes": 10,
          "verifyHint": "举例说明 √2 为什么不是有理数",
          "ownership": "group",
          "ownerId": null,
          "version": "seed-1",
          "versions": [
            "seed-1"
          ]
        },
        {
          "id": "add-subtract",
          "title": "加减法",
          "goal": "熟练整数与小数加减法",
          "estMinutes": 8,
          "verifyHint": "口算 5 道加减法并说明进退位",
          "ownership": "group",
          "ownerId": null,
          "version": "seed-1",
          "versions": [
            "seed-1"
          ]
        },
        {
          "id": "multiply-divide",
          "title": "乘除法",
          "goal": "熟练整数与小数乘除法",
          "estMinutes": 10,
          "verifyHint": "笔算一道两位数乘除并验算",
          "ownership": "group",
          "ownerId": null,
          "version": "seed-1",
          "versions": [
            "seed-1"
          ]
        },
        {
          "id": "mixed-operations",
          "title": "四则混合运算",
          "goal": "掌握运算顺序，正确进行四则混合运算",
          "estMinutes": 10,
          "verifyHint": "算一道带括号的四则混合，说出运算顺序",
          "ownership": "group",
          "ownerId": null,
          "version": "seed-1",
          "versions": [
            "seed-1"
          ]
        },
        {
          "id": "exponent",
          "title": "乘方",
          "goal": "理解乘方与幂，会计算幂",
          "estMinutes": 10,
          "verifyHint": "解释 2³ 的含义并口算",
          "ownership": "group",
          "ownerId": null,
          "version": "seed-1",
          "versions": [
            "seed-1"
          ]
        },
        {
          "id": "square-root",
          "title": "平方根",
          "goal": "理解平方根与开方，会求完全平方数的平方根",
          "estMinutes": 12,
          "verifyHint": "求 √49 并解释平方与开方互逆",
          "ownership": "group",
          "ownerId": null,
          "version": "seed-1",
          "versions": [
            "seed-1"
          ]
        },
        {
          "id": "algebraic-expression",
          "title": "代数式",
          "goal": "会用字母表示数，列代数式",
          "estMinutes": 10,
          "verifyHint": "把「a 的 2 倍加 3」写成代数式并求值",
          "ownership": "group",
          "ownerId": null,
          "version": "seed-1",
          "versions": [
            "seed-1"
          ]
        },
        {
          "id": "like-terms",
          "title": "合并同类项",
          "goal": "识别同类项并合并",
          "estMinutes": 10,
          "verifyHint": "合并 3a + 2b - a + 4b",
          "ownership": "group",
          "ownerId": null,
          "version": "seed-1",
          "versions": [
            "seed-1"
          ]
        },
        {
          "id": "linear-equation",
          "title": "一元一次方程",
          "goal": "会解 ax + b = c 型方程，并能列方程解应用题",
          "estMinutes": 12,
          "verifyHint": "解 3x + 5 = 20，并讲清每一步依据",
          "ownership": "group",
          "ownerId": null,
          "version": "seed-1",
          "versions": [
            "seed-1"
          ]
        },
        {
          "id": "system-linear",
          "title": "二元一次方程组",
          "goal": "会用代入法/消元法解二元一次方程组",
          "estMinutes": 15,
          "verifyHint": "解 {x+y=10, x-y=2}，解释消元思路",
          "ownership": "group",
          "ownerId": null,
          "version": "seed-1",
          "versions": [
            "seed-1"
          ]
        },
        {
          "id": "quadratic-equation",
          "title": "一元二次方程",
          "goal": "会用求根公式/因式分解解一元二次方程",
          "estMinutes": 15,
          "verifyHint": "解 x² - 5x + 6 = 0，说明用的方法",
          "ownership": "group",
          "ownerId": null,
          "version": "seed-1",
          "versions": [
            "seed-1"
          ]
        },
        {
          "id": "function-intro",
          "title": "函数初步",
          "goal": "理解函数概念，会画简单函数图像",
          "estMinutes": 12,
          "verifyHint": "解释「y = 2x」里 x 与 y 的对应关系",
          "ownership": "group",
          "ownerId": null,
          "version": "seed-1",
          "versions": [
            "seed-1"
          ]
        },
        {
          "id": "basic-shapes",
          "title": "基本图形",
          "goal": "认识点、线、面、角的基本概念",
          "estMinutes": 8,
          "verifyHint": "说出线段、射线、直线的区别",
          "ownership": "group",
          "ownerId": null,
          "version": "seed-1",
          "versions": [
            "seed-1"
          ]
        },
        {
          "id": "angle",
          "title": "角",
          "goal": "理解角的度量，掌握余角补角",
          "estMinutes": 10,
          "verifyHint": "画一个 60° 角并量出它的补角",
          "ownership": "group",
          "ownerId": null,
          "version": "seed-1",
          "versions": [
            "seed-1"
          ]
        },
        {
          "id": "parallel-lines",
          "title": "平行线",
          "goal": "理解平行线性质与判定（同位角/内错角）",
          "estMinutes": 12,
          "verifyHint": "画两条平行线被第三条线截，标出内错角并说明相等",
          "ownership": "group",
          "ownerId": null,
          "version": "seed-1",
          "versions": [
            "seed-1"
          ]
        },
        {
          "id": "triangle",
          "title": "三角形",
          "goal": "掌握三角形内角和、三边关系",
          "estMinutes": 10,
          "verifyHint": "证明三角形内角和 180°",
          "ownership": "group",
          "ownerId": null,
          "version": "seed-1",
          "versions": [
            "seed-1"
          ]
        },
        {
          "id": "congruent",
          "title": "全等三角形",
          "goal": "掌握全等判定（SSS/SAS/ASA/AAS/HL）",
          "estMinutes": 15,
          "verifyHint": "证明两个三角形全等并说明用了哪条判定",
          "ownership": "group",
          "ownerId": null,
          "version": "seed-1",
          "versions": [
            "seed-1"
          ]
        },
        {
          "id": "similar",
          "title": "相似三角形",
          "goal": "掌握相似判定与比例性质",
          "estMinutes": 15,
          "verifyHint": "判断两个三角形是否相似并说明理由",
          "ownership": "group",
          "ownerId": null,
          "version": "seed-1",
          "versions": [
            "seed-1"
          ]
        },
        {
          "id": "pythagorean",
          "title": "勾股定理",
          "goal": "会用勾股定理求直角三角形的边",
          "estMinutes": 12,
          "verifyHint": "已知两直角边求斜边，并说明为什么成立",
          "ownership": "group",
          "ownerId": null,
          "version": "seed-1",
          "versions": [
            "seed-1"
          ]
        },
        {
          "id": "circle",
          "title": "圆",
          "goal": "掌握圆的周长、面积与弦、弧",
          "estMinutes": 12,
          "verifyHint": "求半径 5 的圆周长面积并解释公式来源",
          "ownership": "group",
          "ownerId": null,
          "version": "seed-1",
          "versions": [
            "seed-1"
          ]
        },
        {
          "id": "chase-problem",
          "title": "追及问题",
          "goal": "用一元一次方程解追及类应用题",
          "estMinutes": 12,
          "verifyHint": "列方程解一道追及问题",
          "ownership": "group",
          "ownerId": null,
          "version": "seed-1",
          "versions": [
            "seed-1"
          ]
        },
        {
          "id": "concentration-problem",
          "title": "浓度问题",
          "goal": "用一元一次方程解浓度类应用题",
          "estMinutes": 12,
          "verifyHint": "列方程解一道浓度问题",
          "ownership": "group",
          "ownerId": null,
          "version": "seed-1",
          "versions": [
            "seed-1"
          ]
        },
        {
          "id": "profit-loss-problem",
          "title": "盈亏问题",
          "goal": "用一元一次方程解盈亏类应用题",
          "estMinutes": 12,
          "verifyHint": "列方程解一道盈亏问题",
          "ownership": "group",
          "ownerId": null,
          "version": "seed-1",
          "versions": [
            "seed-1"
          ]
        }
      ],
      "edges": [
        {
          "from": "natural-numbers",
          "to": "integers",
          "type": "prereq"
        },
        {
          "from": "integers",
          "to": "rational-numbers",
          "type": "prereq"
        },
        {
          "from": "rational-numbers",
          "to": "real-numbers",
          "type": "prereq"
        },
        {
          "from": "integers",
          "to": "add-subtract",
          "type": "prereq"
        },
        {
          "from": "add-subtract",
          "to": "multiply-divide",
          "type": "prereq"
        },
        {
          "from": "multiply-divide",
          "to": "mixed-operations",
          "type": "prereq"
        },
        {
          "from": "multiply-divide",
          "to": "exponent",
          "type": "prereq"
        },
        {
          "from": "exponent",
          "to": "square-root",
          "type": "prereq"
        },
        {
          "from": "real-numbers",
          "to": "square-root",
          "type": "prereq"
        },
        {
          "from": "rational-numbers",
          "to": "algebraic-expression",
          "type": "prereq"
        },
        {
          "from": "mixed-operations",
          "to": "algebraic-expression",
          "type": "prereq"
        },
        {
          "from": "algebraic-expression",
          "to": "like-terms",
          "type": "prereq"
        },
        {
          "from": "like-terms",
          "to": "linear-equation",
          "type": "prereq"
        },
        {
          "from": "linear-equation",
          "to": "system-linear",
          "type": "prereq"
        },
        {
          "from": "linear-equation",
          "to": "quadratic-equation",
          "type": "prereq"
        },
        {
          "from": "square-root",
          "to": "quadratic-equation",
          "type": "prereq"
        },
        {
          "from": "quadratic-equation",
          "to": "function-intro",
          "type": "prereq"
        },
        {
          "from": "basic-shapes",
          "to": "angle",
          "type": "prereq"
        },
        {
          "from": "angle",
          "to": "parallel-lines",
          "type": "prereq"
        },
        {
          "from": "angle",
          "to": "triangle",
          "type": "prereq"
        },
        {
          "from": "triangle",
          "to": "congruent",
          "type": "prereq"
        },
        {
          "from": "congruent",
          "to": "similar",
          "type": "prereq"
        },
        {
          "from": "triangle",
          "to": "pythagorean",
          "type": "prereq"
        },
        {
          "from": "pythagorean",
          "to": "circle",
          "type": "prereq"
        },
        {
          "from": "chase-problem",
          "to": "linear-equation",
          "type": "instance-of"
        },
        {
          "from": "concentration-problem",
          "to": "linear-equation",
          "type": "instance-of"
        },
        {
          "from": "profit-loss-problem",
          "to": "linear-equation",
          "type": "instance-of"
        }
      ],
      "tutorials": [
        {
          "id": "linear-equation-move-terms",
          "nodeId": "linear-equation",
          "title": "移项合并法",
          "method": "1. 移项（过等号变号）；2. 合并同类项；3. 系数化 1。例：3x + 5 = 20 → 3x = 20 - 5 → 3x = 15 → x = 5。",
          "authorId": "seed",
          "hostInstanceId": "self",
          "visibility": "folded",
          "license": "open",
          "unlockRules": null,
          "version": "seed-1"
        },
        {
          "id": "linear-equation-number-line",
          "nodeId": "linear-equation",
          "title": "数轴图像法",
          "method": "把方程看成数轴上两点重合：左边 3x+5 与右边 20 相等，即在数轴上找到同一点。适合建立直观理解。",
          "authorId": "seed",
          "hostInstanceId": "self",
          "visibility": "folded",
          "license": "open",
          "unlockRules": null,
          "version": "seed-1"
        },
        {
          "id": "rational-numbers-common-denominator",
          "nodeId": "rational-numbers",
          "title": "通分法（分数加减）",
          "method": "异分母分数相加减，先找分母最小公倍数通分，再分子相加减，最后约分。例：1/2 + 1/3 = 3/6 + 2/6 = 5/6。",
          "authorId": "seed",
          "hostInstanceId": "self",
          "visibility": "folded",
          "license": "open",
          "unlockRules": null,
          "version": "seed-1"
        }
      ],
      "issues": [],
      "lightups": []
    },
    "mysql": {
      "format": "forest-tree/v1",
      "tree": {
        "id": "mysql",
        "name": "MySQL 实践",
        "domain": "database",
        "note": "MySQL 8.4 · 用练习记录学习 SQL。每课独立运行，使用示例数据。"
      },
      "nodes": [
        {
          "id": "mysql-select",
          "title": "第一条查询",
          "goal": "用 SELECT 把两段练习时长相加，给结果起个名字。",
          "verifyHint": "把第二段换成 9 分钟，写出修改后的语句和结果。",
          "estMinutes": 5,
          "ownership": "group",
          "ownerId": null,
          "version": "seed-1",
          "versions": [
            "seed-1"
          ]
        },
        {
          "id": "mysql-filter",
          "title": "筛选与排序",
          "goal": "从四条练习中找出时长至少 10 分钟的前两条。",
          "verifyHint": "写出入选的两个 id，解释两个 12 分钟如何打破平局。",
          "estMinutes": 10,
          "ownership": "group",
          "ownerId": null,
          "version": "seed-1",
          "versions": [
            "seed-1"
          ]
        },
        {
          "id": "mysql-group",
          "title": "分组汇总",
          "goal": "计算每个主题的练习次数和总分钟数，仅保留累计至少 20 分钟的主题。",
          "verifyHint": "先列出两组总时长，再说明为什么只有一组通过 HAVING。",
          "estMinutes": 10,
          "ownership": "group",
          "ownerId": null,
          "version": "seed-1",
          "versions": [
            "seed-1"
          ]
        },
        {
          "id": "mysql-join",
          "title": "保留零次目标",
          "goal": "合并目标清单与练习明细，让从未练习的主题也出现在报表里。",
          "verifyHint": "比较 COUNT(*) 与 COUNT(l.id) 在 Music 行上的结果。",
          "estMinutes": 12,
          "ownership": "group",
          "ownerId": null,
          "version": "seed-1",
          "versions": [
            "seed-1"
          ]
        },
        {
          "id": "mysql-window",
          "title": "逐次累计",
          "goal": "保留每次练习的明细，并显示同一主题截至本次的累计时长。",
          "verifyHint": "列出四行累计值，说明去掉 PARTITION BY 后最后一行的变化。",
          "estMinutes": 12,
          "ownership": "group",
          "ownerId": null,
          "version": "seed-1",
          "versions": [
            "seed-1"
          ]
        },
        {
          "id": "mysql-table",
          "title": "建表与写入",
          "goal": "创建当前连接独享的练习表，写入两条记录。",
          "verifyHint": "查回两条记录，说明主键和正数约束分别限制了什么。",
          "estMinutes": 10,
          "ownership": "group",
          "ownerId": null,
          "version": "seed-1",
          "versions": [
            "seed-1"
          ]
        },
        {
          "id": "mysql-transaction",
          "title": "事务回滚",
          "goal": "修改临时表里的一行再撤销，对比修改前后的分钟数。",
          "verifyHint": "记录三次读数，解释 WHERE 限定的范围和 ROLLBACK 撤销的范围。",
          "estMinutes": 12,
          "ownership": "group",
          "ownerId": null,
          "version": "seed-1",
          "versions": [
            "seed-1"
          ]
        },
        {
          "id": "mysql-explain",
          "title": "读执行计划",
          "goal": "用 EXPLAIN 比较主键定位与按普通列筛选的访问方式。",
          "verifyHint": "记录两次 type 和 key，解释为什么估计行数不能当作耗时。",
          "estMinutes": 10,
          "ownership": "group",
          "ownerId": null,
          "version": "seed-1",
          "versions": [
            "seed-1"
          ]
        },
        {
          "id": "mysql-report",
          "title": "综合练习周报",
          "goal": "把每个目标的累计分钟和进度名次放进一张表，包括零次目标和并列名次。",
          "verifyHint": "添加一个同分主题，提交完整查询和四行排名，说明同分后的名次。",
          "estMinutes": 15,
          "ownership": "group",
          "ownerId": null,
          "version": "seed-1",
          "versions": [
            "seed-1"
          ]
        }
      ],
      "edges": [
        {
          "type": "prereq",
          "from": "mysql-select",
          "to": "mysql-filter"
        },
        {
          "type": "prereq",
          "from": "mysql-filter",
          "to": "mysql-group"
        },
        {
          "type": "prereq",
          "from": "mysql-group",
          "to": "mysql-join"
        },
        {
          "type": "prereq",
          "from": "mysql-group",
          "to": "mysql-window"
        },
        {
          "type": "prereq",
          "from": "mysql-select",
          "to": "mysql-table"
        },
        {
          "type": "prereq",
          "from": "mysql-table",
          "to": "mysql-transaction"
        },
        {
          "type": "prereq",
          "from": "mysql-filter",
          "to": "mysql-transaction"
        },
        {
          "type": "prereq",
          "from": "mysql-table",
          "to": "mysql-explain"
        },
        {
          "type": "prereq",
          "from": "mysql-filter",
          "to": "mysql-explain"
        },
        {
          "type": "prereq",
          "from": "mysql-join",
          "to": "mysql-report"
        },
        {
          "type": "prereq",
          "from": "mysql-window",
          "to": "mysql-report"
        }
      ],
      "tutorials": [
        {
          "id": "mysql-select-lab",
          "nodeId": "mysql-select",
          "title": "MySQL · 用 SELECT 计算练习时长",
          "method": "在 MySQL Workbench 中打开练习连接，新建 SQL 标签页。也可以使用 mysql 命令行。复制下方两条语句并全部执行，分号表示一条语句结束。第一条确认服务器版本，第二条直接计算，AS 后面是结果列名，不需要建表。\n\n```sql\nSELECT VERSION() AS server_version;\nSELECT 12 + 18 AS total_mins;\n```\n\n核对结果　第一条显示实际版本，第二条返回一行，total_mins 为 30。\n\n自己试试　把 18 改成 9，再增加一列 (12 + 9) * 60 AS seconds，核对是否得到 1260 秒。",
          "authorId": "seed",
          "hostInstanceId": "self",
          "visibility": "folded",
          "license": "open",
          "unlockRules": null,
          "version": "seed-1",
          "startAction": "打开已连接 MySQL 8.4 的查询窗口，运行两条 SELECT。",
          "resources": [
            {
              "label": "MySQL 8.4 官方手册 · 用 SELECT 计算练习时长",
              "url": "https://dev.mysql.com/doc/refman/8.4/en/select.html",
              "optional": true
            }
          ]
        },
        {
          "id": "mysql-filter-lab",
          "nodeId": "mysql-filter",
          "title": "MySQL · 按 WHERE 条件取前两名",
          "method": "WITH 给本次查询的样例行取名 logs。UNION ALL 依次保留每行。WHERE 先筛选，ORDER BY 先按时长降序，再按编号升序，最后 LIMIT 取两行。每次都要连同 WITH 一起运行。\n\n```sql\nWITH logs(id, topic, mins) AS (\n  SELECT 1, 'SQL', 12 UNION ALL\n  SELECT 2, 'Math', 7 UNION ALL\n  SELECT 3, 'SQL', 18 UNION ALL\n  SELECT 4, 'Math', 12\n)\nSELECT id, topic, mins\nFROM logs\nWHERE mins >= 10\nORDER BY mins DESC, id ASC\nLIMIT 2;\n```\n\n核对结果　第 1 行是 3、SQL、18，第 2 行是 1、SQL、12。编号 4 也有 12 分钟，但排在编号 1 之后。\n\n自己试试　将第二排序键改为 id DESC，验证编号 4 进入前两名。",
          "authorId": "seed",
          "hostInstanceId": "self",
          "visibility": "folded",
          "license": "open",
          "unlockRules": null,
          "version": "seed-1",
          "startAction": "复制整段查询，先只看 logs 的四行数据。",
          "resources": [
            {
              "label": "MySQL 8.4 官方手册 · 按 WHERE 条件取前两名",
              "url": "https://dev.mysql.com/doc/refman/8.4/en/select.html",
              "optional": true
            }
          ]
        },
        {
          "id": "mysql-group-lab",
          "nodeId": "mysql-group",
          "title": "MySQL · 用 GROUP BY 做周报",
          "method": "GROUP BY 把同一主题的行放在一组，COUNT(*) 数行，SUM 累加分钟数。WHERE 在分组前筛行，HAVING 在分组后筛整组。\n\n```sql\nWITH logs(id, topic, mins) AS (\n  SELECT 1, 'SQL', 12 UNION ALL\n  SELECT 2, 'Math', 7 UNION ALL\n  SELECT 3, 'SQL', 18 UNION ALL\n  SELECT 4, 'Math', 12\n)\nSELECT topic, COUNT(*) AS sessions,\n       SUM(mins) AS total_mins\nFROM logs\nGROUP BY topic\nHAVING SUM(mins) >= 20\nORDER BY total_mins DESC;\n```\n\n核对结果　SQL 共 2 次、30 分钟。Math 共 2 次、19 分钟，未通过筛选。\n\n自己试试　改成至少 19 分钟。再在 GROUP BY 前加 WHERE mins >= 10，比较两次结果。",
          "authorId": "seed",
          "hostInstanceId": "self",
          "visibility": "folded",
          "license": "open",
          "unlockRules": null,
          "version": "seed-1",
          "startAction": "先去掉 HAVING 子句，运行两组汇总。",
          "resources": [
            {
              "label": "MySQL 8.4 官方手册 · 用 GROUP BY 做周报",
              "url": "https://dev.mysql.com/doc/refman/8.4/en/group-by-handling.html",
              "optional": true
            }
          ]
        },
        {
          "id": "mysql-join-lab",
          "nodeId": "mysql-join",
          "title": "MySQL · 用 LEFT JOIN 查漏练主题",
          "method": "以 goals 为左表，ON 指定同一主题才匹配。LEFT JOIN 为没匹配到的目标保留一行，右表各列为空。COUNT(l.id) 只数非空编号，COALESCE 把空总时长显示为 0。\n\n```sql\nWITH goals(topic) AS (\n  SELECT 'SQL' UNION ALL\n  SELECT 'Music'\n), logs(id, topic, mins) AS (\n  SELECT 1, 'SQL', 12 UNION ALL\n  SELECT 2, 'SQL', 18\n)\nSELECT g.topic, COUNT(l.id) AS sessions,\n       COALESCE(SUM(l.mins), 0) AS total_mins\nFROM goals AS g\nLEFT JOIN logs AS l ON l.topic = g.topic\nGROUP BY g.topic\nORDER BY g.topic;\n```\n\n核对结果　Music 为 0 次、0 分钟，SQL 为 2 次、30 分钟。\n\n自己试试　把 COUNT(l.id) 改成 COUNT(*)，解释 Music 为什么变成 1。再换成 INNER JOIN 看哪行消失。",
          "authorId": "seed",
          "hostInstanceId": "self",
          "visibility": "folded",
          "license": "open",
          "unlockRules": null,
          "version": "seed-1",
          "startAction": "把 goals 和 logs 中的主题一一配对。",
          "resources": [
            {
              "label": "MySQL 8.4 官方手册 · 用 LEFT JOIN 查漏练主题",
              "url": "https://dev.mysql.com/doc/refman/8.4/en/join.html",
              "optional": true
            }
          ]
        },
        {
          "id": "mysql-window-lab",
          "nodeId": "mysql-window",
          "title": "MySQL · 用窗口函数跟踪进度",
          "method": "SUM 加上 OVER 后，每行仍各自输出。PARTITION BY 为每个主题单独累计，窗口内按 id 排序，ROWS 指定从第一行到当前行。最外层排序决定展示顺序。\n\n```sql\nWITH logs(id, topic, mins) AS (\n  SELECT 1, 'SQL', 12 UNION ALL\n  SELECT 2, 'Math', 7 UNION ALL\n  SELECT 3, 'SQL', 18 UNION ALL\n  SELECT 4, 'Math', 12\n)\nSELECT id, topic, mins,\n       SUM(mins) OVER (\n         PARTITION BY topic ORDER BY id\n         ROWS BETWEEN UNBOUNDED PRECEDING AND CURRENT ROW\n       ) AS running_mins\nFROM logs\nORDER BY id;\n```\n\n核对结果　按编号得到 12、7、30、19。第 3 行沿用第 1 行的 SQL 累计。\n\n自己试试　去掉 PARTITION BY topic，再运行并解释最后一行为什么变为 49。",
          "authorId": "seed",
          "hostInstanceId": "self",
          "visibility": "folded",
          "license": "open",
          "unlockRules": null,
          "version": "seed-1",
          "startAction": "先按编号手算 SQL 和 Math 各自的累计分钟数。",
          "resources": [
            {
              "label": "MySQL 8.4 官方手册 · 用窗口函数跟踪进度",
              "url": "https://dev.mysql.com/doc/refman/8.4/en/window-functions-usage.html",
              "optional": true
            }
          ]
        },
        {
          "id": "mysql-table-lab",
          "nodeId": "mysql-table",
          "title": "MySQL · 创建临时表并 INSERT",
          "method": "新开空闲连接，选中有创建临时表权限的练习库。在同一连接运行，建表失败就停止。断开连接会清理临时表，重练时请新开连接。每列有自己的类型。PRIMARY KEY 保证编号唯一，NOT NULL 不接受空值，CHECK 要求分钟数大于零。显式列名决定写入顺序。\n\n```sql\nCREATE TEMPORARY TABLE practice_lab (\n  id INT PRIMARY KEY,\n  topic VARCHAR(24) NOT NULL,\n  mins INT NOT NULL,\n  CHECK (mins > 0)\n) ENGINE = InnoDB;\nINSERT INTO practice_lab (id, topic, mins)\nVALUES (1, 'SQL', 12), (2, 'Math', 7);\nSELECT id, topic, mins\nFROM practice_lab ORDER BY id;\n```\n\n核对结果　两条练习分别是 SQL 12 分钟、Math 7 分钟。\n\n自己试试　在 VALUES 列表末尾追加第三组 (3, 'SQL', 8)，新开连接运行修改后的整段。",
          "authorId": "seed",
          "hostInstanceId": "self",
          "visibility": "folded",
          "license": "open",
          "unlockRules": null,
          "version": "seed-1",
          "startAction": "新开练习连接并选择练习库，先运行建表语句。",
          "resources": [
            {
              "label": "MySQL 8.4 官方手册 · 创建临时表并 INSERT",
              "url": "https://dev.mysql.com/doc/refman/8.4/en/create-temporary-table.html",
              "optional": true
            }
          ]
        },
        {
          "id": "mysql-transaction-lab",
          "nodeId": "mysql-transaction",
          "title": "MySQL · 用事务试改一条记录",
          "method": "新开空闲连接，选中有创建临时表权限的练习库。在同一连接运行，建表失败就停止。断开连接会清理临时表，重练时请新开连接。不要在已有事务的连接里练习。先提交两行样例，再开启新事务。UPDATE 只改编号 1，同一事务可以读到自己的修改。ROLLBACK 取消这次未提交的改动。\n\n```sql\nCREATE TEMPORARY TABLE practice_lab (\n  id INT PRIMARY KEY,\n  topic VARCHAR(24) NOT NULL,\n  mins INT NOT NULL,\n  CHECK (mins > 0)\n) ENGINE = InnoDB;\nINSERT INTO practice_lab (id, topic, mins)\nVALUES (1, 'SQL', 12), (2, 'Math', 7);\nCOMMIT;\nSELECT mins FROM practice_lab WHERE id = 1;\nSTART TRANSACTION;\nUPDATE practice_lab SET mins = mins + 5 WHERE id = 1;\nSELECT mins FROM practice_lab WHERE id = 1;\nROLLBACK;\nSELECT mins FROM practice_lab WHERE id = 1;\n```\n\n核对结果　依次读到 12、17、12。初始数据在本次事务开始之前已提交。\n\n自己试试　新开练习连接，把最后的 ROLLBACK 改成 COMMIT，预测并验证第三次读数。",
          "authorId": "seed",
          "hostInstanceId": "self",
          "visibility": "folded",
          "license": "open",
          "unlockRules": null,
          "version": "seed-1",
          "startAction": "用新的练习连接，先执行到 START TRANSACTION 之前。",
          "resources": [
            {
              "label": "MySQL 8.4 官方手册 · 用事务试改一条记录",
              "url": "https://dev.mysql.com/doc/refman/8.4/en/commit.html",
              "optional": true
            }
          ]
        },
        {
          "id": "mysql-explain-lab",
          "nodeId": "mysql-explain",
          "title": "MySQL · 用 EXPLAIN 检查查询",
          "method": "新开空闲连接，选中有创建临时表权限的练习库。在同一连接运行，建表失败就停止。断开连接会清理临时表，重练时请新开连接。使用传统表格格式。type 描述访问方式，key 是实际选择的索引，rows 是优化器估计读取的行数。两行样例用于认列，不能据此推断真实负载的性能。\n\n```sql\nCREATE TEMPORARY TABLE practice_lab (\n  id INT PRIMARY KEY,\n  topic VARCHAR(24) NOT NULL,\n  mins INT NOT NULL,\n  CHECK (mins > 0)\n) ENGINE = InnoDB;\nINSERT INTO practice_lab (id, topic, mins)\nVALUES (1, 'SQL', 12), (2, 'Math', 7);\nEXPLAIN FORMAT=TRADITIONAL\nSELECT * FROM practice_lab WHERE id = 2;\nEXPLAIN FORMAT=TRADITIONAL\nSELECT * FROM practice_lab WHERE mins = 7;\n```\n\n核对结果　主键等值查询通常显示 const 和 PRIMARY，普通列查询通常显示 ALL 和空 key。以实际计划为准。\n\n自己试试　把第二个条件换成 id = 1，比较两次 key 是否一致。",
          "authorId": "seed",
          "hostInstanceId": "self",
          "visibility": "folded",
          "license": "open",
          "unlockRules": null,
          "version": "seed-1",
          "startAction": "新开练习连接建临时表，找到第一份计划的 key 列。",
          "resources": [
            {
              "label": "MySQL 8.4 官方手册 · 用 EXPLAIN 检查查询",
              "url": "https://dev.mysql.com/doc/refman/8.4/en/explain.html",
              "optional": true
            }
          ]
        },
        {
          "id": "mysql-report-lab",
          "nodeId": "mysql-report",
          "title": "MySQL · 组合 CTE 与 DENSE_RANK",
          "method": "先按目标左连接明细并分组，再在汇总结果上按分钟数排名。DENSE_RANK 让同分者并列，下一名连续。外层增加主题排序，让并列行的展示顺序稳定。\n\n```sql\nWITH goals(topic) AS (\n  SELECT 'SQL' UNION ALL SELECT 'Math'\n  UNION ALL SELECT 'Music'\n), logs(topic, mins) AS (\n  SELECT 'SQL', 12 UNION ALL\n  SELECT 'SQL', 18 UNION ALL SELECT 'Math', 19\n), totals AS (\n  SELECT g.topic, COALESCE(SUM(l.mins), 0) AS total_mins\n  FROM goals AS g\n  LEFT JOIN logs AS l ON l.topic = g.topic\n  GROUP BY g.topic\n)\nSELECT topic, total_mins,\n       DENSE_RANK() OVER (ORDER BY total_mins DESC) AS place_no\nFROM totals\nORDER BY place_no, topic;\n```\n\n核对结果　SQL 30 分钟第 1，Math 19 分钟第 2，Music 0 分钟第 3。\n\n自己试试　给 goals 加入 Art，同时给 logs 加一条 Art 19 分钟，核对排名为 1、2、2、3。",
          "authorId": "seed",
          "hostInstanceId": "self",
          "visibility": "folded",
          "license": "open",
          "unlockRules": null,
          "version": "seed-1",
          "startAction": "先让 totals 返回每个主题一行，再计算名次。",
          "resources": [
            {
              "label": "MySQL 8.4 官方手册 · 组合 CTE 与 DENSE_RANK",
              "url": "https://dev.mysql.com/doc/refman/8.4/en/window-functions-usage.html",
              "optional": true
            }
          ]
        }
      ]
    }
  };
})(typeof window !== "undefined" ? window : globalThis);
