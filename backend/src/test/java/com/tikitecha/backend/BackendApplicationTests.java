package com.tikitecha.backend;

import org.junit.jupiter.api.Test;
import org.springframework.boot.test.context.SpringBootTest;

@SpringBootTest(properties = "league.scheduler.enabled=false")
class BackendApplicationTests {

	@Test
	void contextLoads() {
	}

}
